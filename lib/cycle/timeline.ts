/**
 * The pure half of the timeline: which month goes where around the today line,
 * and the small sums the cards show. Kept apart from the queries so it can be
 * tested on its own and so the ticket, which runs in the browser, can use the
 * calendar and message helpers without the database client.
 */
import { shortDate } from "./announcement";
import { addMonths, monthOf, type DayString, type MonthString } from "./dates";
import { voteMonthFor } from "./month-choice";
import { MONTHS_AHEAD } from "./year";

export type TimelineOuting = {
  id: string;
  month: MonthString;
  status: "open" | "announced" | "done";
  kind: "restaurant" | "party";
  chosenDate: DayString | null;
};

/** One past year: its dinners in calendar order, minus any pulled down as rate cards. */
export type PastYear = {
  year: number;
  /** Every dinner that year, for "N dinners". */
  count: number;
  /** The ones shown as stubs under the year. */
  outings: TimelineOuting[];
};

export type AheadEntry =
  | { type: "ticket"; outing: TimelineOuting }
  | {
      type: "nights";
      month: MonthString;
      outing: TimelineOuting | null;
      /** The month taking Availability, closing on the 22nd. */
      open: boolean;
      /** Carries the Month Vote. */
      vote: boolean;
    }
  | { type: "year"; year: number };

export type Timeline = {
  /** Years before the ones shown, oldest first. Each collapses to one row. */
  earlier: PastYear[];
  /** Past years shown in full, oldest first, each opening with its band. */
  shown: PastYear[];
  /** Dinners the viewer went to and has not rated: just above the today line. */
  rate: TimelineOuting[];
  /** Everything from the today line down, in calendar order. */
  ahead: AheadEntry[];
};

export type ViewerPast = {
  /** Outings the viewer is down as having gone to. */
  attended: ReadonlySet<string>;
  /**
   * When the viewer rated each Outing they rated, as epoch ms. A card rated in the
   * last few minutes stays where it was, so the note field does not jump away
   * from under the thumb the moment the first star saves.
   */
  ratedAt: ReadonlyMap<string, number>;
};

/** How long a just-rated card stays above the line. */
export const RATE_STAYS_MS = 30 * 60 * 1000;

/**
 * Lay the months out around today.
 *
 * Past: every finished dinner that had a night, grouped by year. The current year
 * is shown in full; earlier years collapse to one row each — except that in a
 * year with no dinner yet, last year stays open, so January is not a blank page.
 *
 * Ahead: anything settled but not yet finished becomes a ticket; the soonest open
 * month is "open"; every month with no Outing from next month to a year out takes
 * nights, the month after next carrying the vote.
 */
export function buildTimeline(input: {
  today: DayString;
  now: number;
  outings: readonly TimelineOuting[];
  viewer: ViewerPast;
  monthsAhead?: number;
}): Timeline {
  const { today, now, viewer } = input;
  const thisMonth = monthOf(today);
  const thisYear = Number(today.slice(0, 4));
  const sorted = [...input.outings].sort((a, b) => a.month.localeCompare(b.month));

  // Past.
  const finished = sorted.filter((o) => o.status === "done" && o.chosenDate);
  const needsRating = (o: TimelineOuting) => {
    if (!viewer.attended.has(o.id)) return false;
    const at = viewer.ratedAt.get(o.id);
    return at === undefined || now - at < RATE_STAYS_MS;
  };
  const rate = finished.filter(needsRating);
  const rateIds = new Set(rate.map((o) => o.id));

  const byYear = new Map<number, TimelineOuting[]>();
  for (const outing of finished) {
    const year = Number(outing.month.slice(0, 4));
    const list = byYear.get(year);
    if (list) list.push(outing);
    else byYear.set(year, [outing]);
  }
  const years = [...byYear.keys()].sort((a, b) => a - b);
  const openFrom = byYear.has(thisYear) ? thisYear : thisYear - 1;
  const asYear = (year: number): PastYear => {
    const all = byYear.get(year) ?? [];
    return {
      year,
      count: all.length,
      outings: all.filter((o) => !rateIds.has(o.id)),
    };
  };
  const earlier = years.filter((y) => y < openFrom).map(asYear);
  const shown = years.filter((y) => y >= openFrom).map(asYear);

  // Ahead.
  const last = addMonths(thisMonth, input.monthsAhead ?? MONTHS_AHEAD);
  const voteMonth = voteMonthFor(today);
  const byMonth = new Map(sorted.map((o) => [o.month, o]));
  const openMonth = sorted.find((o) => o.status === "open")?.month ?? null;
  const live = sorted.filter((o) => o.status !== "done");
  let cursor = live.length > 0 && live[0].month < thisMonth ? live[0].month : thisMonth;

  const ahead: AheadEntry[] = [];
  let year = thisYear;
  while (cursor <= last) {
    const outing = byMonth.get(cursor) ?? null;
    let entry: AheadEntry | null = null;
    if (outing?.status === "announced") entry = { type: "ticket", outing };
    else if (outing?.status === "open") {
      entry = { type: "nights", month: cursor, outing, open: cursor === openMonth, vote: false };
    } else if (!outing && cursor > thisMonth) {
      entry = { type: "nights", month: cursor, outing: null, open: false, vote: cursor === voteMonth };
    }
    if (entry) {
      const entryYear = Number(cursor.slice(0, 4));
      if (entryYear !== year) {
        ahead.push({ type: "year", year: entryYear });
        year = entryYear;
      }
      ahead.push(entry);
    }
    cursor = addMonths(cursor, 1);
  }

  return { earlier, shown, rate, ahead };
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: DayString, to: DayString): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

/** "in 3 days" inside a fortnight, nothing on the night or further out. */
export function inDaysLabel(today: DayString, day: DayString): string | null {
  const n = daysBetween(today, day);
  if (n < 1 || n > 14) return null;
  return `in ${n} day${n === 1 ? "" : "s"}`;
}

/** The tag in the corner of a ticket. */
export function ticketTag(input: {
  today: DayString;
  chosenDate: DayString | null;
  closeDay: DayString;
}): "Tonight" | "Just drawn" | null {
  if (input.chosenDate === input.today) return "Tonight";
  if (input.today === input.closeDay) return "Just drawn";
  return null;
}

export type Podium = { outingId: string; place: string; average: number }[];

/**
 * The year band's top three by average score. Unrated dinners are out. A tie goes
 * to the one more people rated, then to the earlier dinner.
 */
export function topThree(
  visits: readonly {
    outingId: string;
    month: MonthString;
    place: string;
    average: number | null;
    ratingCount: number;
  }[],
): Podium {
  return visits
    .filter((v): v is typeof v & { average: number } => v.average !== null && v.ratingCount > 0)
    .sort(
      (a, b) =>
        b.average - a.average ||
        b.ratingCount - a.ratingCount ||
        a.month.localeCompare(b.month),
    )
    .slice(0, 3)
    .map((v) => ({ outingId: v.outingId, place: v.place, average: v.average }));
}

/** Eight table times, 6:00 to 9:30pm, as stored ("19:30"). */
export const TABLE_TIMES = [
  "18:00",
  "18:30",
  "19:00",
  "19:30",
  "20:00",
  "20:30",
  "21:00",
  "21:30",
] as const;

export const DEFAULT_TABLE_TIME = "19:30";

/** "19:30" → "7:30pm". */
export function formatTime(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const hour = ((h + 11) % 12) + 1;
  return `${hour}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
}

/** "19:30" → "7:30", for the time grid where pm goes without saying. */
export function shortTime(time: string): string {
  return formatTime(time).replace(/[ap]m$/, "");
}

export type BookedDinner = {
  place: string;
  area: string | null;
  chosenDate: DayString;
  time: string | null;
  size: number | null;
};

/** The line sent to the group and put in the calendar entry. */
export function bookedMessage(d: BookedDinner): string {
  const where = d.area ? `${d.place}, ${d.area}` : d.place;
  const when = d.time ? `${shortDate(d.chosenDate)} at ${formatTime(d.time)}` : shortDate(d.chosenDate);
  const table = d.size ? `, table for ${d.size}` : "";
  return `Reso dinner: ${where}. ${when}${table}.`;
}

function compact(day: DayString): string {
  return day.replaceAll("-", "");
}

function nextDay(day: DayString): DayString {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * A Google Calendar "add event" link. Times are London wall-clock (ctz), three
 * hours long; with no time it is an all-day entry.
 */
export function googleCalendarUrl(d: BookedDinner): string {
  let dates: string;
  if (d.time) {
    const [h, m] = d.time.split(":").map(Number);
    const start = `${compact(d.chosenDate)}T${String(h).padStart(2, "0")}${String(m).padStart(2, "0")}00`;
    const endHour = h + 3;
    const endDay = endHour >= 24 ? nextDay(d.chosenDate) : d.chosenDate;
    const end = `${compact(endDay)}T${String(endHour % 24).padStart(2, "0")}${String(m).padStart(2, "0")}00`;
    dates = `${start}/${end}`;
  } else {
    dates = `${compact(d.chosenDate)}/${compact(nextDay(d.chosenDate))}`;
  }
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `Reso · ${d.place}`,
    dates,
    ctz: "Europe/London",
    location: [d.place, d.area, "London"].filter(Boolean).join(", "),
    details: bookedMessage(d),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function whatsAppUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/** "★★★★☆" */
export function starRow(score: number): string {
  const n = Math.max(0, Math.min(5, Math.round(score)));
  return "★".repeat(n) + "☆".repeat(5 - n);
}
