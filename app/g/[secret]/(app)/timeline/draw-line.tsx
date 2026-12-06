import type { MonthString } from "@/lib/cycle/dates";

/**
 * PLACEHOLDER — owned by the "month cards" build (ticket 38). Rendered by the
 * timeline under the open month only. Contract: signature must not change.
 *
 * "3 in the draw · Add a place", opening the draw sheet; or "Dinner party · no
 * draw this month" in a party month.
 */
export async function DrawLine(props: {
  secret: string;
  month: MonthString;
  memberId: string;
}) {
  return <div data-placeholder="draw-line">{props.month}</div>;
}
