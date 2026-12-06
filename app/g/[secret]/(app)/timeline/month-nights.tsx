import type { DayString, MonthString } from "@/lib/cycle/dates";

/**
 * PLACEHOLDER — owned by the "month cards" build (tickets 37, 38). The timeline
 * renders one of these for every future month; this file's signature is the
 * contract between the two builds and must not change.
 *
 * Renders the whole card body for a month that can still take nights: the
 * calendar, who's free, "Not in yet" (open month), and the Month Vote when
 * `vote` is true. Draws its own border: amber while `open` and the viewer has
 * tapped nothing.
 */
export async function MonthNights(props: {
  secret: string;
  month: MonthString;
  memberId: string;
  today: DayString;
  /** The month currently taking Availability, closing on the 22nd. */
  open: boolean;
  /** Carry the Month Vote (the month after next). */
  vote: boolean;
}) {
  return <div data-placeholder="month-nights">{props.month}</div>;
}
