import { asc, eq } from "drizzle-orm";

import type { MonthString } from "@/lib/cycle/dates";
import { getDb } from "@/lib/db";
import { members, outings, picks, type PriceTier } from "@/lib/db/schema";

export type DrawData = {
  tier: PriceTier;
  party: boolean;
  /** Every Pick in each tier: tickets, not places. */
  counts: Record<PriceTier, number>;
  /** The viewer's own Picks. Nobody else's are shown, so the Draw stays a surprise. */
  mine: { id: string; name: string; tier: PriceTier }[];
};

/**
 * What "3 in the draw" needs for one month: its Outing's tier, how many Picks sit
 * in each tier, and the viewer's own. Counted the way the Draw's pool is: every
 * Pick in the tier is a ticket. Null when the month has no Outing yet.
 */
export async function loadDraw(
  month: MonthString,
  memberId: string,
): Promise<DrawData | null> {
  const db = getDb();
  const [[outing], all] = await Promise.all([
    db
      .select({ tier: outings.tier, kind: outings.kind })
      .from(outings)
      .where(eq(outings.month, month))
      .limit(1),
    db
      .select({
        id: picks.id,
        name: picks.name,
        tier: picks.tier,
        memberId: picks.memberId,
      })
      .from(picks)
      .innerJoin(members, eq(members.id, picks.memberId))
      .orderBy(asc(picks.createdAt), asc(picks.id)),
  ]);
  if (!outing) return null;

  const counts: Record<PriceTier, number> = { low: 0, medium: 0, high: 0 };
  for (const pick of all) counts[pick.tier] += 1;

  return {
    tier: outing.tier,
    party: outing.kind === "party",
    counts,
    mine: all
      .filter((pick) => pick.memberId === memberId)
      .map(({ id, name, tier }) => ({ id, name, tier })),
  };
}
