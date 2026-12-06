import { daysInMonth, type DayString, type MonthString } from "@/lib/cycle/dates";
import { everyoneFor } from "@/lib/cycle/nights-load";
import { loadVote, rotaFor } from "@/lib/cycle/vote";

import { NightsCard } from "./nights-card";

/**
 * Renders the whole card body for a month that can still take nights: the
 * calendar, who's free, "Not in yet" (open month), and the Month Vote when
 * `vote` is true. Draws its own border: amber while `open` and the viewer has
 * tapped nothing.
 *
 * The open month writes Availability; later months write Advance Availability,
 * which moves into the month's Availability when its Outing opens. Both go
 * through the same whole-month save, so the card does not need to know which.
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
  const { secret, month, memberId, today, open } = props;

  const [everyone, vote] = await Promise.all([
    everyoneFor(today),
    props.vote ? rotaFor(month).then((rota) => loadVote(month, memberId, rota)) : null,
  ]);

  const free: Record<DayString, string[]> = {};
  for (const day of daysInMonth(month)) {
    const ids = everyone.free[day];
    if (ids && ids.length > 0) free[day] = ids;
  }

  return (
    <NightsCard
      secret={secret}
      month={month}
      today={today}
      open={open}
      me={memberId}
      people={everyone.people}
      free={free}
      vote={
        vote
          ? {
              mine: vote.mine,
              voted: Object.values(vote.byChoice).reduce((sum, names) => sum + names.length, 0),
            }
          : null
      }
    />
  );
}
