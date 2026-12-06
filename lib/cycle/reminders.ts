/**
 * The pure half of the reminders: every kind, when it is due, who hears it, and
 * the words it goes out with.
 *
 * Kept apart from the queries so the Admin's Reminders screen can preview the
 * wording in the browser, and so "what is due today" can be tested without a
 * database. The sending lives in ./messages.ts.
 *
 * WORDING IS A DRAFT. The Admin can rewrite any of it from Admin › Reminders;
 * what is here is only what goes out when she has not.
 */
import type { OutingKind, OutingStatus, PriceTier } from "@/lib/db/schema";

import { monthName, shortDate } from "./announcement";
import {
  addMonths,
  closeDayFor,
  daysInMonth,
  openDayFor,
  stockUpDayFor,
  type DayString,
  type MonthString,
} from "./dates";
import { formatPriceTier } from "./tier";

export type MessageKind =
  | "opened"
  | "vote-open"
  | "stock-up"
  | "nights-early"
  | "empty-draw"
  | "last-call"
  | "closing-soon"
  | "nights-lastday"
  | "last-one"
  | "months-ahead"
  | "vote-lastday"
  | "announced"
  | "your-pick"
  | "book-nudge"
  | "host-needed"
  | "booked"
  | "headcount"
  | "week-before"
  | "day-before"
  | "dinner-day"
  | "rate"
  | "rate-again"
  | "verdict";

/**
 * everyone     — every Member still in the Group.
 * not-in-yet   — no Availability for the Outing yet.
 * the-last-one — the one Member with no Availability, when there is exactly one.
 * hasnt-voted  — no Month Vote for the month the kind is about.
 * admins       — the Admins.
 * going        — free on the Chosen Date; after the dinner, who went.
 * went-unrated — went, and has not given it stars.
 * picker       — whoever added the Drawn Pick, else the Admins.
 * pick-owner   — whoever added the Drawn Pick, and nobody else.
 * booker       — whoever marked the table booked.
 */
export type Audience =
  | "everyone"
  | "not-in-yet"
  | "the-last-one"
  | "hasnt-voted"
  | "admins"
  | "going"
  | "went-unrated"
  | "picker"
  | "pick-owner"
  | "booker";

export type ReminderGroup = "Before the draw" | "The draw" | "The dinner" | "After";

export const REMINDER_GROUPS: readonly ReminderGroup[] = [
  "Before the draw",
  "The draw",
  "The dinner",
  "After",
];

export type Reminder = {
  kind: MessageKind;
  group: ReminderGroup;
  /** As the Admin reads it: "15th", "A week before". */
  when: string;
  /** As the Admin reads it: "Anyone not in yet". */
  who: string;
  audience: Audience;
  defaultOn: boolean;
  /** The wording the Admin starts editing from. Only the placeholders below. */
  template: { title: string; body: string };
  /** Notifications sharing a tag replace one another rather than stacking. */
  tag: string;
  /** Sent when someone taps, not by the morning run. */
  tapped?: boolean;
};

/** Ticket 42's table, in the order the Admin sees it. */
export const REMINDERS: readonly Reminder[] = [
  {
    kind: "opened",
    group: "Before the draw",
    when: "1st",
    who: "Everyone",
    audience: "everyone",
    defaultOn: true,
    template: { title: "{month} is open", body: "Tap the evenings you can do." },
    tag: "month",
  },
  {
    kind: "vote-open",
    group: "Before the draw",
    when: "1st",
    who: "Everyone",
    audience: "everyone",
    defaultOn: true,
    template: { title: "Vote on {next}", body: "£, ££, £££ or a dinner party?" },
    tag: "vote",
  },
  {
    kind: "stock-up",
    group: "Before the draw",
    when: "5th",
    who: "Everyone",
    audience: "everyone",
    defaultOn: true,
    template: {
      title: "Add some places",
      body: "{month} is a {tier} month. Anywhere you fancy, it takes ten seconds.",
    },
    tag: "list",
  },
  {
    kind: "nights-early",
    group: "Before the draw",
    when: "8th",
    who: "Anyone not in yet",
    audience: "not-in-yet",
    defaultOn: true,
    template: {
      title: "Which nights in {month}?",
      body: "{n} of {total} are in. Tap the evenings you can do.",
    },
    tag: "month",
  },
  {
    kind: "empty-draw",
    group: "Before the draw",
    when: "15th, if the draw is empty",
    who: "Everyone",
    audience: "everyone",
    defaultOn: true,
    template: {
      title: "Nothing in the {tier} draw",
      body: "Add a place before {month} closes, or there is nothing to draw.",
    },
    tag: "list",
  },
  {
    kind: "last-call",
    group: "Before the draw",
    when: "15th",
    who: "Anyone not in yet",
    audience: "not-in-yet",
    defaultOn: true,
    template: {
      title: "{month} closes in a week",
      body: "{n} of {total} are in. Yours are still blank.",
    },
    tag: "month",
  },
  {
    kind: "closing-soon",
    group: "Before the draw",
    when: "20th",
    who: "Anyone not in yet",
    audience: "not-in-yet",
    defaultOn: true,
    template: {
      title: "{month} closes in two days",
      body: "Last chance to tap the evenings you can do.",
    },
    tag: "month",
  },
  {
    kind: "nights-lastday",
    group: "Before the draw",
    when: "21st",
    who: "Anyone not in yet",
    audience: "not-in-yet",
    defaultOn: true,
    template: {
      title: "{month} closes tomorrow",
      body: "Tap your evenings today, or you count as busy all month.",
    },
    tag: "month",
  },
  {
    kind: "last-one",
    group: "Before the draw",
    when: "Before the draw, when one person is left",
    who: "That person",
    audience: "the-last-one",
    defaultOn: true,
    template: {
      title: "You're the last one",
      body: "{n} of {total} are in for {month}. Just yours to go.",
    },
    tag: "month",
  },
  {
    kind: "months-ahead",
    group: "Before the draw",
    when: "1st of Jan, Apr, Jul and Oct",
    who: "Everyone",
    audience: "everyone",
    defaultOn: false,
    template: {
      title: "The months ahead",
      body: "Mark the evenings you already know you're free, in Settings.",
    },
    tag: "year",
  },
  {
    kind: "vote-lastday",
    group: "Before the draw",
    when: "Last day of the month",
    who: "Anyone who hasn't voted",
    audience: "hasnt-voted",
    defaultOn: false,
    template: { title: "Last day to vote on {next}", body: "{n} of {total} have voted." },
    tag: "vote",
  },
  {
    kind: "announced",
    group: "The draw",
    when: "22nd",
    who: "Everyone",
    audience: "everyone",
    defaultOn: true,
    template: { title: "{month} is settled", body: "{place}, {date}." },
    tag: "month",
  },
  {
    kind: "your-pick",
    group: "The draw",
    when: "22nd",
    who: "Whoever added the place",
    audience: "pick-owner",
    defaultOn: true,
    template: { title: "Your place was drawn", body: "{place}, {date}. Can you book it?" },
    tag: "booking",
  },
  {
    kind: "book-nudge",
    group: "The draw",
    when: "3 days after the draw, if not booked",
    who: "Whoever added the place, else the Admins",
    audience: "picker",
    defaultOn: true,
    template: {
      title: "{place} isn't booked yet",
      body: "You picked it, so it's yours to book for {date}. Tap the ticket once it's done.",
    },
    tag: "booking",
  },
  {
    kind: "host-needed",
    group: "The draw",
    when: "3 days after the draw, dinner party months",
    who: "Everyone",
    audience: "everyone",
    defaultOn: true,
    template: {
      title: "Who's hosting {month}?",
      body: "It's a dinner party on {date}. Someone needs to host.",
    },
    tag: "booking",
  },
  {
    kind: "booked",
    group: "The draw",
    when: "When someone taps Booked",
    who: "Everyone",
    audience: "everyone",
    defaultOn: true,
    template: {
      title: "{place} is booked",
      body: "{name} booked it for {date} at {time}, table for {n}.",
    },
    tag: "booking",
    tapped: true,
  },
  {
    kind: "headcount",
    group: "The draw",
    when: "When someone changes plans after booking",
    who: "Whoever booked",
    audience: "booker",
    defaultOn: true,
    template: { title: "Now {n} for {place}", body: "{name} changed their plans." },
    tag: "booking",
    tapped: true,
  },
  {
    kind: "week-before",
    group: "The dinner",
    when: "A week before",
    who: "Everyone going",
    audience: "going",
    defaultOn: true,
    template: { title: "{place} in a week", body: "{date}, {time}." },
    tag: "dinner",
  },
  {
    kind: "day-before",
    group: "The dinner",
    when: "The day before",
    who: "Everyone going",
    audience: "going",
    defaultOn: true,
    template: { title: "{place} tomorrow", body: "{time}, table for {n}." },
    tag: "dinner",
  },
  {
    kind: "dinner-day",
    group: "The dinner",
    when: "On the day, 9am",
    who: "Everyone going",
    audience: "going",
    defaultOn: true,
    template: { title: "Tonight: {place}", body: "{time}." },
    tag: "dinner",
  },
  {
    kind: "rate",
    group: "After",
    when: "The morning after",
    who: "Everyone who went",
    audience: "going",
    defaultOn: true,
    template: { title: "How was {place}?", body: "Give it a score while you still remember." },
    tag: "dinner",
  },
  {
    kind: "rate-again",
    group: "After",
    when: "3 days after, if not rated",
    who: "Anyone who went and hasn't rated",
    audience: "went-unrated",
    defaultOn: false,
    template: { title: "No stars from you yet", body: "How was {place}?" },
    tag: "dinner",
  },
  {
    kind: "verdict",
    group: "After",
    when: "A week after",
    who: "Everyone",
    audience: "everyone",
    defaultOn: true,
    template: { title: "{place} scored {n}", body: "See everyone's stars." },
    tag: "dinner",
  },
];

const BY_KIND = new Map(REMINDERS.map((reminder) => [reminder.kind, reminder]));

export function reminderFor(kind: MessageKind): Reminder {
  return BY_KIND.get(kind)!;
}

export function isMessageKind(value: string): value is MessageKind {
  return BY_KIND.has(value as MessageKind);
}

/** The Admin's say over one kind, as stored in reminder_settings. */
export type ReminderSetting = {
  enabled: boolean;
  title: string | null;
  body: string | null;
};

export type ReminderSettings = ReadonlyMap<string, ReminderSetting>;

/** No row means the default. */
export function isEnabled(kind: MessageKind, settings: ReminderSettings): boolean {
  return settings.get(kind)?.enabled ?? reminderFor(kind).defaultOn;
}

// --- Wording -------------------------------------------------------------------

export type MessageFacts = {
  month: string;
  place: string | null;
  party: boolean;
  /** Members with any Availability for the Outing. */
  answered: number;
  /** Members still in the Group. */
  total: number;
  announcement: string;
  /** Picks in this month's tier. */
  inTier: number;
  tierLabel: string;
  chosenDate: DayString | null;
  pickedBy: string | null;
  booked: boolean;
  tier?: PriceTier;
  /** The booked time, "19:30". */
  time?: string | null;
  /** The headcount the table is booked for. */
  bookedFor?: number | null;
  /** Everyone at the table now, guests included. */
  heads?: number;
  /** Month Votes cast for the month after this Outing. */
  voted?: number;
  /** The group's average stars, once there are some. */
  stars?: number | null;
  /** Who a tapped message is about: the booker, or whoever changed plans. */
  name?: string | null;
};

/** "19:30" → "7:30pm", "19:00" → "7pm". Anything else comes back as it was. */
export function formatTime(time: string | null | undefined): string {
  if (!time) return "";
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return time;
  const hours = Number(match[1]);
  const minutes = match[2];
  const suffix = hours >= 12 ? "pm" : "am";
  const twelve = hours % 12 === 0 ? 12 : hours % 12;
  return minutes === "00" ? `${twelve}${suffix}` : `${twelve}:${minutes}${suffix}`;
}

export const PLACEHOLDERS = [
  "month",
  "next",
  "place",
  "date",
  "time",
  "tier",
  "n",
  "total",
  "name",
] as const;

export type Placeholder = (typeof PLACEHOLDERS)[number];

function placeName(facts: MessageFacts): string {
  if (facts.party) return "The dinner party";
  return facts.place ?? "Dinner";
}

/** What each placeholder stands for, for one kind and one Outing. */
export function placeholderValues(
  kind: MessageKind,
  facts: MessageFacts,
): Record<Placeholder, string> {
  const n = (() => {
    switch (kind) {
      case "verdict":
        return facts.stars == null ? "" : facts.stars.toFixed(1);
      case "vote-open":
      case "vote-lastday":
        return String(facts.voted ?? 0);
      case "booked":
        return String(facts.bookedFor ?? facts.heads ?? "");
      case "headcount":
      case "day-before":
      case "dinner-day":
        return String(facts.heads ?? facts.bookedFor ?? "");
      default:
        return String(facts.answered);
    }
  })();

  const name =
    kind === "booked" || kind === "headcount" ? (facts.name ?? "") : (facts.name ?? facts.pickedBy ?? "");

  return {
    month: monthName(facts.month),
    next: monthName(addMonths(facts.month.slice(0, 7) + "-01", 1)),
    place: placeName(facts),
    date: facts.chosenDate ? shortDate(facts.chosenDate) : "",
    time: formatTime(facts.time),
    tier: facts.tier ? formatPriceTier(facts.tier) : facts.tierLabel,
    n,
    total: String(facts.total),
    name,
  };
}

/**
 * Fill {placeholders} in the Admin's wording. Unknown ones are left out rather
 * than printed, and the gaps that leaves are tidied so a missing time does not
 * read "at ,".
 */
export function fillPlaceholders(
  text: string,
  values: Partial<Record<string, string>>,
): string {
  const known = new Set<string>(PLACEHOLDERS);
  return text
    .replace(/\{([a-zA-Z]+)\}/g, (_match, key: string) =>
      known.has(key) ? (values[key] ?? "") : "",
    )
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([.,!?;:])/g, "$1")
    .replace(/ (?:at|for)(?=[.,!?;:])/g, "")
    .replace(/([,;:])(?=[.,!?])/g, "")
    .trim();
}

/** The built-in wording, used whenever the Admin has not written her own. */
export function copyFor(
  kind: MessageKind,
  facts: MessageFacts,
): { title: string; body: string } {
  const month = monthName(facts.month);
  const place = placeName(facts);
  const values = placeholderValues(kind, facts);
  const at = facts.time ? ` at ${formatTime(facts.time)}` : "";
  const on = facts.chosenDate ? ` for ${shortDate(facts.chosenDate)}` : "";

  switch (kind) {
    case "opened":
      return { title: `${month} is open`, body: "Tap the evenings you can do." };
    case "stock-up":
      return {
        title: "Add some places",
        body: `${month} is a ${facts.tierLabel} month. Anywhere you fancy — it takes ten seconds.`,
      };
    case "closing-soon":
      return {
        title: `${month} closes in two days`,
        body: "Last chance to tap the evenings you can do.",
      };
    case "last-call":
      return {
        title: `${month} closes in a week`,
        body: `${facts.answered} of ${facts.total} are in. Yours are still blank.`,
      };
    case "announced":
      return { title: `${month} is settled`, body: facts.announcement };
    case "your-pick":
      return {
        title: "Your place was drawn",
        body: `${facts.place ?? "Your place"}${
          facts.chosenDate ? `, ${shortDate(facts.chosenDate)}` : ""
        }. Can you book it?`,
      };
    case "book-nudge":
      return {
        title: `${facts.place ?? "The table"} isn't booked yet`,
        body: `You picked it, so it's yours to book${on}. Tap the ticket once it's done.`,
      };
    case "host-needed":
      return {
        title: `Who's hosting ${month}?`,
        body: facts.chosenDate
          ? `It's a dinner party on ${shortDate(facts.chosenDate)}. Someone needs to host.`
          : "It's a dinner party. Someone needs to host.",
      };
    case "booked":
      return {
        title: `${facts.place ?? "The table"} is booked`,
        body: `${facts.name ?? "Someone"} booked it${on}${at}${
          values.n ? `, table for ${values.n}` : ""
        }.`,
      };
    case "headcount":
      return {
        title: `Now ${values.n} for ${facts.place ?? "dinner"}`,
        body: `${facts.name ?? "Someone"} changed their plans.${
          facts.bookedFor != null ? ` The table is booked for ${facts.bookedFor}.` : ""
        }`,
      };
    case "week-before":
      return {
        title: `${place} in a week`,
        body: facts.booked ? facts.announcement : `${facts.announcement} Still not booked.`,
      };
    case "day-before":
      return { title: `${place} tomorrow`, body: facts.announcement };
    case "dinner-day":
      return {
        title: `Tonight: ${place}`,
        body: facts.time
          ? `${formatTime(facts.time)}${values.n ? `, table for ${values.n}` : ""}.`
          : "See you there.",
      };
    case "rate":
      return {
        title: facts.party ? "How was the dinner party?" : `How was ${facts.place ?? "it"}?`,
        body: "Give it a score while you still remember.",
      };
    case "verdict":
      return {
        title: values.n ? `${place} scored ${values.n}` : `${place}: the verdict`,
        body: "See everyone's stars.",
      };
    default: {
      const { template } = reminderFor(kind);
      return {
        title: fillPlaceholders(template.title, values),
        body: fillPlaceholders(template.body, values),
      };
    }
  }
}

/**
 * The words that actually go out: the Admin's, filled in, where she has written
 * some, and the built-in wording otherwise. Title and message are separate, so
 * she can change one and keep the other.
 */
export function wordingFor(
  kind: MessageKind,
  facts: MessageFacts,
  setting: ReminderSetting | undefined,
): { title: string; body: string } {
  const fallback = copyFor(kind, facts);
  if (!setting?.title && !setting?.body) return fallback;
  const values = placeholderValues(kind, facts);
  return {
    title: setting.title ? fillPlaceholders(setting.title, values) || fallback.title : fallback.title,
    body: setting.body ? fillPlaceholders(setting.body, values) : fallback.body,
  };
}

// --- When ----------------------------------------------------------------------

/** What the morning run needs to know about one Outing to decide what is due. */
export type OutingState = {
  month: MonthString;
  status: OutingStatus;
  kind: OutingKind;
  chosenDate: DayString | null;
  /** A Drawn Pick exists. */
  hasPlace: boolean;
  booked: boolean;
  /** Picks in the Outing's tier. */
  inTier: number;
  /** Members still in the Group. */
  total: number;
  /** Of those, how many have no Availability for this Outing. */
  notIn: number;
  /** Ratings given for this Visit. */
  ratings: number;
};

export function addDays(day: DayString, delta: number): DayString {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/** A day of the month the Outing opens in: `dayOfOpenMonth("2027-01-01", 8)` is 8 Dec. */
function dayOfOpenMonth(month: MonthString, day: number): DayString {
  return `${openDayFor(month).slice(0, 7)}-${String(day).padStart(2, "0")}`;
}

const QUARTER_STARTS = new Set(["01", "04", "07", "10"]);

/**
 * Every kind due today for one Outing, before the Admin's switches.
 *
 * The cron runs once a day at 9am London, so a kind is due "on or after" its day
 * and the ledger in sent_messages keeps it to once. Kinds that were added later,
 * or that hang off a past dinner, carry an upper bound too, so switching one on
 * cannot wake every old month at once.
 *
 * The Month Vote kinds hang off the Outing that opened this month, whatever its
 * status: on the last day of the month it has already been drawn, and the vote
 * it carries is for the month after it.
 */
export function kindsDueOn(outing: OutingState, today: DayString): MessageKind[] {
  const due: MessageKind[] = [];
  const restaurant = outing.kind !== "party";
  const openDay = openDayFor(outing.month);
  const closeDay = closeDayFor(outing.month);
  const monthBefore = openDay <= today && today < outing.month;

  if (monthBefore) {
    due.push("vote-open");
    if (QUARTER_STARTS.has(openDay.slice(5, 7))) due.push("months-ahead");
    const lastDay = daysInMonth(openDay).at(-1)!;
    if (today >= lastDay) due.push("vote-lastday");
  }

  if (outing.status === "open") {
    due.push("opened");

    // The 5th, unconditionally: the point is to keep people opening the app,
    // not only to rescue an empty list. Not for a dinner party, with no list.
    if (restaurant && today >= stockUpDayFor(outing.month)) due.push("stock-up");
    if (today >= dayOfOpenMonth(outing.month, 8)) due.push("nights-early");

    // A week before Close Day, derived from closeDayFor so the nudge cannot
    // drift away from the close.
    if (today >= addDays(closeDay, -7)) {
      if (restaurant && outing.inTier === 0) due.push("empty-draw");
      due.push("last-call");
    }
    if (today >= addDays(closeDay, -2)) due.push("closing-soon");
    if (today >= addDays(closeDay, -1)) due.push("nights-lastday");
    if (outing.total >= 2 && outing.notIn === 1) due.push("last-one");
  }

  if (outing.status === "announced") {
    due.push("announced");

    // With the announcement, or within a few days of it if the run was missed.
    if (restaurant && outing.hasPlace && today <= addDays(closeDay, 3)) {
      due.push("your-pick");
    }

    // Three days after the draw, the person whose place it is hears that the
    // table is still theirs to book. Once, and only while it is unbooked.
    if (restaurant && outing.hasPlace && !outing.booked && today >= addDays(closeDay, 3)) {
      due.push("book-nudge");
    }

    if (
      !restaurant &&
      today >= addDays(closeDay, 3) &&
      today <= addDays(closeDay, 10)
    ) {
      due.push("host-needed");
    }

    if (outing.chosenDate) {
      if (today >= addDays(outing.chosenDate, -7)) due.push("week-before");
      if (today >= addDays(outing.chosenDate, -1)) due.push("day-before");
      if (today >= outing.chosenDate) due.push("dinner-day");
    }
  }

  if (outing.status === "done" && outing.chosenDate) {
    const after = (days: number) => addDays(outing.chosenDate!, days);
    if (today <= after(7)) due.push("rate");
    if (today >= after(3) && today <= after(10)) due.push("rate-again");
    if (outing.ratings > 0 && today >= after(7) && today <= after(14)) due.push("verdict");
  }

  return due;
}

/** What is due today with the Admin's switches applied. A kind that is off is never claimed. */
export function dueKinds(
  outing: OutingState,
  today: DayString,
  settings: ReminderSettings,
): MessageKind[] {
  return kindsDueOn(outing, today).filter((kind) => isEnabled(kind, settings));
}

// --- Who -----------------------------------------------------------------------

/** Members still in the Group with no Availability for the Outing. */
export function notInYet(members: readonly string[], answered: readonly string[]): string[] {
  const done = new Set(answered);
  return members.filter((id) => !done.has(id));
}

/** The one Member left to answer, or nobody when it is not exactly one. */
export function theLastOne(members: readonly string[], answered: readonly string[]): string[] {
  const left = notInYet(members, answered);
  return left.length === 1 ? left : [];
}

/** Members who have not voted on the month. */
export function hasntVoted(members: readonly string[], voted: readonly string[]): string[] {
  return notInYet(members, voted);
}

/** Who went and has not rated it. */
export function wentUnrated(went: readonly string[], rated: readonly string[]): string[] {
  return notInYet(went, rated);
}

/**
 * Whoever added the Drawn Pick. If they have left the Group, the book-nudge
 * goes to the Admins instead — a booking nobody is chasing is worse than a nudge
 * nobody asked for — while "your place was drawn" goes to nobody.
 */
export function pickerAudience(
  picker: { id: string; archived: boolean } | null,
  admins: readonly string[],
  fallBackToAdmins: boolean,
): string[] {
  if (picker && !picker.archived) return [picker.id];
  return fallBackToAdmins ? [...admins] : [];
}

/** The average of the stars given, to one decimal place's worth, or null. */
export function averageStars(scores: readonly number[]): number | null {
  if (scores.length === 0) return null;
  return Math.round((scores.reduce((sum, s) => sum + s, 0) / scores.length) * 10) / 10;
}
