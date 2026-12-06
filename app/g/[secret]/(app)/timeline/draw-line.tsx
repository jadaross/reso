import { monthName } from "@/lib/cycle/announcement";
import type { MonthString } from "@/lib/cycle/dates";

import { loadDraw } from "./draw-data";
import styles from "./draw-line.module.css";
import { DrawButton } from "./draw-sheet";

/**
 * Rendered by the timeline under the open month only.
 *
 * "3 in the draw · Add a place", opening the draw sheet; or "Dinner party · no
 * draw this month" in a party month.
 */
export async function DrawLine(props: {
  secret: string;
  month: MonthString;
  memberId: string;
}) {
  const draw = await loadDraw(props.month, props.memberId);
  if (!draw) return null;

  if (draw.party) {
    return (
      <div className={styles.line}>
        <span>
          <b>Dinner party</b> &middot; no draw this month
        </span>
      </div>
    );
  }

  return (
    <DrawButton
      secret={props.secret}
      monthName={monthName(props.month)}
      tier={draw.tier}
      counts={draw.counts}
      mine={draw.mine}
    />
  );
}
