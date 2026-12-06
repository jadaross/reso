import { asc, eq, inArray } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { members, outings, picks, ratings } from "@/lib/db/schema";

import type { Seat } from "./booking";
import { closeDayFor, type DayString, type MonthString } from "./dates";
import { loadReveal, loadVisits } from "./month-view";
import { buildTimeline, topThree, type Podium, type Timeline } from "./timeline";

type Tier = "low" | "medium" | "high";

/** A settled month, as the ticket draws it. Serialisable: it crosses to the browser. */
export type TicketData = {
  outingId: string;
  month: MonthString;
  kind: "restaurant" | "party";
  tier: Tier;
  chosenDate: DayString | null;
  closeDay: DayString;
  place: string | null;
  area: string | null;
  pickedBy: string | null;
  pickedByMe: boolean;
  seats: Seat[];
  viewerId: string;
  viewerDays: string[];
  bookedBy: string | null;
  bookedFor: number | null;
  bookedTime: string | null;
};

/** One Member's line under an opened stub. */
export type PastPerson = {
  name: string;
  went: boolean;
  score: number | null;
  note: string | null;
};

/** A finished dinner, as a rate card or a stub. */
export type PastData = {
  outingId: string;
  month: MonthString;
  kind: "restaurant" | "party";
  tier: Tier;
  chosenDate: DayString;
  place: string;
  area: string | null;
  went: number;
  average: number | null;
  attended: boolean;
  mine: { score: number; note: string | null } | null;
  people: PastPerson[];
};

export type TimelineData = {
  timeline: Timeline;
  tickets: Map<string, TicketData>;
  past: Map<string, PastData>;
  podiums: Map<number, Podium>;
  tiers: Map<string, { kind: "restaurant" | "party"; tier: Tier }>;
};

/** Everything the timeline needs, in as few reads as it can manage. */
export async function loadTimeline(input: {
  memberId: string;
  today: DayString;
  now?: number;
}): Promise<TimelineData> {
  const db = getDb();
  const { memberId, today } = input;

  const [rows, visits, myRatings, roster] = await Promise.all([
    db.select().from(outings).orderBy(asc(outings.month)),
    loadVisits(),
    db
      .select({ outingId: ratings.outingId, createdAt: ratings.createdAt })
      .from(ratings)
      .where(eq(ratings.memberId, memberId)),
    db
      .select({ id: members.id, name: members.name, archivedAt: members.archivedAt })
      .from(members)
      .orderBy(asc(members.name)),
  ]);

  const timeline = buildTimeline({
    today,
    now: input.now ?? Date.now(),
    outings: rows.map((row) => ({
      id: row.id,
      month: row.month,
      status: row.status,
      kind: row.kind,
      chosenDate: row.chosenDate,
    })),
    viewer: {
      attended: new Set(
        visits.filter((v) => v.attendees.includes(memberId)).map((v) => v.outingId),
      ),
      ratedAt: new Map(myRatings.map((r) => [r.outingId, r.createdAt.getTime()])),
    },
  });

  const tiers = new Map(rows.map((row) => [row.id, { kind: row.kind, tier: row.tier }]));

  // Past.
  const past = new Map<string, PastData>();
  for (const visit of visits) {
    if (!visit.chosenDate) continue;
    const party = visit.kind === "party";
    const attendees = new Set(visit.attendees);
    const scored = new Map(visit.ratings.map((r) => [r.memberId, r]));
    const people: PastPerson[] = roster
      .filter((m) => !m.archivedAt || attendees.has(m.id) || scored.has(m.id))
      .map((m) => ({
        name: m.name,
        went: attendees.has(m.id),
        score: scored.get(m.id)?.score ?? null,
        note: scored.get(m.id)?.note?.trim() || null,
      }))
      .sort((a, b) => Number(b.went) - Number(a.went));
    const mine = scored.get(memberId);
    past.set(visit.outingId, {
      outingId: visit.outingId,
      month: visit.month,
      kind: visit.kind,
      tier: visit.tier,
      chosenDate: visit.chosenDate,
      place: visit.place ?? (party ? "Dinner party" : "No place drawn"),
      area: party ? null : visit.address,
      went: visit.went + visit.guests,
      average: visit.averageScore,
      attended: attendees.has(memberId),
      mine: mine ? { score: mine.score, note: mine.note } : null,
      people,
    });
  }

  const podiums = new Map<number, Podium>();
  for (const year of [...timeline.earlier, ...timeline.shown]) {
    const ids = new Set(
      visits
        .filter((v) => v.chosenDate && Number(v.month.slice(0, 4)) === year.year)
        .map((v) => v.outingId),
    );
    podiums.set(
      year.year,
      topThree(
        [...ids].flatMap((id) => {
          const p = past.get(id);
          return p
            ? [
                {
                  outingId: id,
                  month: p.month,
                  place: p.place,
                  average: p.average,
                  ratingCount: p.people.filter((x) => x.score !== null).length,
                },
              ]
            : [];
        }),
      ),
    );
  }

  // Tickets.
  const settled = timeline.ahead.flatMap((e) => (e.type === "ticket" ? [e.outing.id] : []));
  const settledRows = rows.filter((row) => settled.includes(row.id));
  const drawnIds = settledRows.flatMap((row) => (row.drawnPickId ? [row.drawnPickId] : []));
  const [reveals, drawn] = await Promise.all([
    Promise.all(settledRows.map((row) => loadReveal(row, memberId))),
    drawnIds.length
      ? db
          .select({ id: picks.id, memberId: picks.memberId })
          .from(picks)
          .where(inArray(picks.id, drawnIds))
      : Promise.resolve([]),
  ]);
  const pickHolder = new Map(drawn.map((p) => [p.id, p.memberId]));

  const tickets = new Map<string, TicketData>();
  settledRows.forEach((row, index) => {
    const reveal = reveals[index];
    tickets.set(row.id, {
      outingId: row.id,
      month: row.month,
      kind: row.kind,
      tier: row.tier,
      chosenDate: row.chosenDate,
      closeDay: closeDayFor(row.month),
      place: reveal.place,
      area: reveal.address,
      pickedBy: reveal.pickedBy,
      pickedByMe: row.drawnPickId ? pickHolder.get(row.drawnPickId) === memberId : false,
      seats: reveal.seats,
      viewerId: memberId,
      viewerDays: reveal.viewerDays,
      bookedBy: reveal.bookedBy,
      bookedFor: reveal.bookedFor,
      bookedTime: row.bookedAt ? row.bookedTime : null,
    });
  });

  return { timeline, tickets, past, podiums, tiers };
}
