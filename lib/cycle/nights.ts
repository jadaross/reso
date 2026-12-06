/**
 * The pure half of a month's nights card on the timeline: who is free when, the
 * night that leads, and who has not answered. Kept apart from the queries
 * because the card itself runs in the browser.
 */
import { tiedForLead, type AvailabilityEntry } from "./chosen-date";
import { daysInMonth, type DayString, type MonthString } from "./dates";

export type Person = { id: string; name: string };

/** Who is free on each day, as Member ids. Days nobody can do may be absent. */
export type FreeByDay = Record<DayString, readonly string[]>;

/**
 * Everyone's nights for one month, with the viewer's own taken from the screen
 * rather than the server, so a tap shows at once.
 */
export function freeWithMine(
  month: MonthString,
  free: FreeByDay,
  me: string,
  mine: ReadonlySet<DayString>,
): Record<DayString, string[]> {
  const out: Record<DayString, string[]> = {};
  for (const day of daysInMonth(month)) {
    const ids = (free[day] ?? []).filter((id) => id !== me);
    if (mine.has(day)) ids.push(me);
    if (ids.length > 0) out[day] = ids;
  }
  return out;
}

/**
 * The night that leads: the most people free.
 *
 * Ranked by the same rule Close Day uses to pick the Chosen Date (most people,
 * then a Friday or Saturday, then the earliest), so the ringed night is the one
 * that would actually win. Null when nobody has tapped anything.
 */
export function bestNight(
  month: MonthString,
  free: FreeByDay,
): { day: DayString; count: number } | null {
  const entries: AvailabilityEntry[] = [];
  for (const day of daysInMonth(month)) {
    for (const memberId of free[day] ?? []) entries.push({ memberId, day });
  }
  return tiedForLead(daysInMonth(month), entries)[0] ?? null;
}

/** The ring goes on the best night only once it is a night for more than one. */
export const RING_FROM = 2;

/**
 * What the line under the grid says.
 *
 * Two separate things, so they can never be mistaken for each other: the night
 * that leads (only once it is ringed, and always the ringed night), and the day
 * the viewer is pointing at or just tapped, which never claims to be the best.
 */
export function nightsInfo(
  best: { day: DayString; count: number } | null,
  looking: DayString | null,
  free: FreeByDay,
  people: readonly Person[],
): {
  best: { day: DayString; names: string[] } | null;
  looking: { day: DayString; names: string[] } | null;
} {
  const leads = best && best.count >= RING_FROM ? best.day : null;
  return {
    best: leads ? { day: leads, names: namesOn(leads, free, people) } : null,
    looking:
      looking && looking !== leads
        ? { day: looking, names: namesOn(looking, free, people) }
        : null,
  };
}

/** Names of the people free on a day, in the Group's order. */
export function namesOn(day: DayString, free: FreeByDay, people: readonly Person[]): string[] {
  const ids = new Set(free[day] ?? []);
  return people.filter((person) => ids.has(person.id)).map((person) => person.name);
}

/** People who have not tapped a single night of the month. */
export function notInYet(
  month: MonthString,
  free: FreeByDay,
  people: readonly Person[],
): string[] {
  const answered = new Set<string>();
  for (const day of daysInMonth(month)) {
    for (const id of free[day] ?? []) answered.add(id);
  }
  return people.filter((person) => !answered.has(person.id)).map((person) => person.name);
}

/** "Jack", "Jack and Sophie", "Jack, Scotty and Sophie". */
export function listNames(names: readonly string[]): string {
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The line under an open month's grid. */
export function waitingLine(names: readonly string[]): string {
  return names.length === 0 ? "Everyone’s in" : `Not in yet: ${listNames(names)}`;
}
