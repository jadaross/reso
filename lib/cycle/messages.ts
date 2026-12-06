import { and, desc, eq, inArray, isNull } from "drizzle-orm";

import { getDb } from "@/lib/db";
import {
  availability,
  groupSecrets,
  members,
  monthVotes,
  outings,
  picks,
  plusOnes,
  pushSubscriptions,
  ratings,
  sentMessages,
} from "@/lib/db/schema";
import { sendToSubscriptions } from "@/lib/push/send";

import { announcementText } from "./announcement";
import { goingMembers } from "./attendance";
import { guestsGoing, headcount } from "./booking";
import { addMonths, todayInLondon, type DayString } from "./dates";
import { loadReminderSetting, loadReminderSettings } from "./reminder-settings";
import {
  averageStars,
  dueKinds,
  hasntVoted,
  isEnabled,
  notInYet,
  pickerAudience,
  reminderFor,
  theLastOne,
  wentUnrated,
  wordingFor,
  type Audience,
  type MessageFacts,
  type MessageKind,
  type OutingState,
} from "./reminders";

export { copyFor } from "./reminders";
export type { MessageFacts, MessageKind } from "./reminders";

const TIER_WORD = { low: "cheap", medium: "middling", high: "expensive" } as const;

type OutingRow = typeof outings.$inferSelect;

/*
 * The message calendar: which kinds exist, when each is due and who hears it
 * live in ./reminders.ts; this file finds the people and sends.
 *
 * Every timed kind fires at most once per Outing, enforced by a unique key on
 * (outing, kind) rather than by the job knowing what day it is — Hobby's cron may
 * double-fire and does not retry, so "have we sent this yet" is the only safe
 * question to ask. A kind the Admin has switched off is never claimed, so
 * switching it back on later still works.
 */

/** The live Group Link, so a notification opens the app rather than a dead path. */
async function groupPath(): Promise<string> {
  const [live] = await getDb()
    .select({ secret: groupSecrets.secret })
    .from(groupSecrets)
    .where(isNull(groupSecrets.revokedAt))
    .limit(1);
  return live ? `/g/${live.secret}` : "/";
}

function subscriptionsOf() {
  return getDb()
    .select({
      id: pushSubscriptions.id,
      endpoint: pushSubscriptions.endpoint,
      p256dh: pushSubscriptions.p256dh,
      auth: pushSubscriptions.auth,
    })
    .from(pushSubscriptions)
    .innerJoin(members, eq(members.id, pushSubscriptions.memberId));
}

/** Every live Member's id, for a push to the whole Group. */
export async function everyoneIds(): Promise<string[]> {
  const rows = await getDb()
    .select({ id: members.id })
    .from(members)
    .where(isNull(members.archivedAt));
  return rows.map((row) => row.id);
}

async function adminIds(): Promise<string[]> {
  const rows = await getDb()
    .select({ id: members.id })
    .from(members)
    .where(and(isNull(members.archivedAt), eq(members.isAdmin, true)));
  return rows.map((row) => row.id);
}

async function answeredIds(outingId: string): Promise<string[]> {
  const rows = await getDb()
    .selectDistinct({ memberId: availability.memberId })
    .from(availability)
    .where(eq(availability.outingId, outingId));
  return rows.map((row) => row.memberId);
}

async function picker(outing: OutingRow) {
  if (!outing.drawnPickId) return null;
  const [row] = await getDb()
    .select({ id: picks.memberId, archivedAt: members.archivedAt })
    .from(picks)
    .innerJoin(members, eq(members.id, picks.memberId))
    .where(eq(picks.id, outing.drawnPickId))
    .limit(1);
  return row ? { id: row.id, archived: Boolean(row.archivedAt) } : null;
}

/** The Members one kind goes to, for one Outing. */
async function recipients(audience: Audience, outing: OutingRow): Promise<string[]> {
  const db = getDb();
  switch (audience) {
    case "everyone":
      return everyoneIds();
    case "admins":
      return adminIds();
    case "not-in-yet":
      // Nagging people who have already answered is how a group app gets muted.
      return notInYet(await everyoneIds(), await answeredIds(outing.id));
    case "the-last-one":
      return theLastOne(await everyoneIds(), await answeredIds(outing.id));
    case "hasnt-voted": {
      const voted = await db
        .select({ memberId: monthVotes.memberId })
        .from(monthVotes)
        .where(eq(monthVotes.month, addMonths(outing.month, 1)));
      return hasntVoted(
        await everyoneIds(),
        voted.map((row) => row.memberId),
      );
    }
    case "going":
      return (await goingMembers(outing)).map((row) => row.id);
    case "went-unrated": {
      const [went, rated] = await Promise.all([
        goingMembers(outing),
        db
          .select({ memberId: ratings.memberId })
          .from(ratings)
          .where(eq(ratings.outingId, outing.id)),
      ]);
      return wentUnrated(
        went.map((row) => row.id),
        rated.map((row) => row.memberId),
      );
    }
    case "picker":
      return pickerAudience(await picker(outing), await adminIds(), true);
    case "pick-owner":
      return pickerAudience(await picker(outing), [], false);
    case "booker":
      return outing.bookedBy ? [outing.bookedBy] : [];
  }
}

/**
 * Push something to a set of Members right now. Archived Members are skipped.
 * Returns how many Devices it reached.
 */
export async function pushToMembers(
  memberIds: string[],
  copy: { title: string; body: string; tag: string },
): Promise<number> {
  if (memberIds.length === 0) return 0;
  const subscriptions = await subscriptionsOf().where(
    and(isNull(members.archivedAt), inArray(members.id, memberIds)),
  );
  const { sent } = await sendToSubscriptions(subscriptions, {
    ...copy,
    url: await groupPath(),
  });
  return sent;
}

/**
 * Send one message kind for one Outing, unless it has already gone.
 *
 * The claim is written first and the push sent second: a crash after sending would
 * otherwise send it twice on the next run, and a missed notification is a far
 * smaller problem than a duplicate one.
 */
export async function sendOnce(
  outing: OutingRow,
  kind: MessageKind,
  copy: { title: string; body: string },
): Promise<{ sent: number; skipped: boolean }> {
  const claimed = await getDb()
    .insert(sentMessages)
    .values({ outingId: outing.id, kind })
    .onConflictDoNothing()
    .returning({ id: sentMessages.id });

  if (claimed.length === 0) return { sent: 0, skipped: true };

  const reminder = reminderFor(kind);
  const sent = await pushToMembers(await recipients(reminder.audience, outing), {
    ...copy,
    tag: reminder.tag,
  });
  return { sent, skipped: false };
}

/**
 * A kind that goes out when someone taps — Booked, or a change of plans after
 * it. No ledger, because each tap is its own event, but the Admin's switch and
 * wording apply exactly as they do to the morning run.
 */
export async function sendTapped(
  kind: Extract<MessageKind, "booked" | "headcount">,
  outing: OutingRow,
  extra: Partial<MessageFacts>,
): Promise<number> {
  const setting = await loadReminderSetting(kind);
  if (!isEnabled(kind, setting ? new Map([[kind, setting]]) : new Map())) return 0;

  const facts = { ...(await factsFor(outing)), ...extra };
  const reminder = reminderFor(kind);
  return pushToMembers(await recipients(reminder.audience, outing), {
    ...wordingFor(kind, facts, setting),
    tag: reminder.tag,
  });
}

/** The facts the wording needs for one Outing, as things stand. */
export async function factsFor(outing: OutingRow): Promise<MessageFacts> {
  return (await loadOuting(outing)).facts;
}

/** The facts for the wording and the state for "what is due", in one go. */
async function loadOuting(
  outing: OutingRow,
): Promise<{ facts: MessageFacts; state: OutingState }> {
  const db = getDb();
  const [tapped, going, plusOneRows, everyone, drawn, inTier, booker, votes, stars] =
    await Promise.all([
      answeredIds(outing.id),
      goingMembers(outing),
      db
        .select({ memberId: plusOnes.memberId, name: members.name })
        .from(plusOnes)
        .innerJoin(members, eq(members.id, plusOnes.memberId))
        .where(eq(plusOnes.outingId, outing.id)),
      everyoneIds(),
      outing.drawnPickId
        ? db
            .select({ name: picks.name, pickedBy: members.name })
            .from(picks)
            .innerJoin(members, eq(members.id, picks.memberId))
            .where(eq(picks.id, outing.drawnPickId))
            .limit(1)
        : Promise.resolve([]),
      db.select({ id: picks.id }).from(picks).where(eq(picks.tier, outing.tier)),
      outing.bookedBy
        ? db
            .select({ name: members.name })
            .from(members)
            .where(eq(members.id, outing.bookedBy))
            .limit(1)
        : Promise.resolve([]),
      db
        .select({ memberId: monthVotes.memberId })
        .from(monthVotes)
        .innerJoin(members, eq(members.id, monthVotes.memberId))
        .where(
          and(eq(monthVotes.month, addMonths(outing.month, 1)), isNull(members.archivedAt)),
        ),
      db
        .select({ score: ratings.score })
        .from(ratings)
        .where(eq(ratings.outingId, outing.id)),
    ]);

  const live = new Set(everyone);
  const answered = tapped.filter((id) => live.has(id));
  const goingNames = going.map((row) => row.name);
  const pickedBy = drawn[0]?.pickedBy ?? null;
  const place = drawn[0]?.name ?? null;

  const facts: MessageFacts = {
    month: outing.month,
    place,
    party: outing.kind === "party",
    answered: answered.length,
    total: everyone.length,
    inTier: inTier.length,
    tier: outing.tier,
    tierLabel: TIER_WORD[outing.tier],
    chosenDate: outing.chosenDate,
    pickedBy,
    booked: Boolean(outing.bookedAt),
    time: outing.bookedTime,
    bookedFor: outing.bookedFor,
    heads: headcount(
      going.map((row) => row.id),
      plusOneRows.map((row) => row.memberId),
    ),
    voted: votes.length,
    stars: averageStars(stars.map((row) => row.score)),
    announcement: announcementText({
      month: outing.month,
      kind: outing.kind,
      chosenDate: outing.chosenDate,
      place,
      area: null,
      tier: outing.tier,
      going: goingNames.length,
      guests: guestsGoing(
        goingNames,
        plusOneRows.map((row) => row.name),
      ),
      tickets: 0,
      pickedBy,
      bookedBy: outing.bookedAt ? (booker[0]?.name ?? "someone") : null,
    }),
  };

  const state: OutingState = {
    month: outing.month,
    status: outing.status,
    kind: outing.kind,
    chosenDate: outing.chosenDate,
    hasPlace: Boolean(place),
    booked: Boolean(outing.bookedAt),
    inTier: inTier.length,
    total: everyone.length,
    notIn: everyone.length - answered.length,
    ratings: stars.length,
  };

  return { facts, state };
}

/**
 * Everything due today, across every Outing.
 *
 * Driven by what is true today rather than by the calendar date, so a cron that
 * fires late, twice, or not at all still converges on the right state.
 */
export async function sendDueMessages(
  today: DayString = todayInLondon(),
): Promise<{ kind: MessageKind; month: string; sent: number }[]> {
  const done: { kind: MessageKind; month: string; sent: number }[] = [];
  const settings = await loadReminderSettings();

  const live = await getDb()
    .select()
    .from(outings)
    .where(inArray(outings.status, ["open", "announced", "done"]));

  for (const outing of live) {
    const { facts, state } = await loadOuting(outing);
    for (const kind of dueKinds(state, today, settings)) {
      const copy = wordingFor(kind, facts, settings.get(kind));
      const { sent, skipped } = await sendOnce(outing, kind, copy);
      if (!skipped) done.push({ kind, month: outing.month, sent });
    }
  }

  return done;
}

/**
 * The Outing a reminder's preview should describe: the settled dinner for the
 * kinds about the draw and the dinner, the open month for the ones before it,
 * and the last dinner for the ones after.
 */
export async function previewFacts(): Promise<{
  before: MessageFacts | null;
  settled: MessageFacts | null;
  after: MessageFacts | null;
}> {
  const db = getDb();
  const latest = (status: "open" | "announced" | "done") =>
    db
      .select()
      .from(outings)
      .where(eq(outings.status, status))
      .orderBy(desc(outings.month))
      .limit(1);
  const [[open], [announced], [past]] = await Promise.all([
    latest("open"),
    latest("announced"),
    latest("done"),
  ]);
  const [before, settled, after] = await Promise.all(
    [open, announced, past].map((row) => (row ? factsFor(row) : Promise.resolve(null))),
  );
  return { before, settled, after };
}
