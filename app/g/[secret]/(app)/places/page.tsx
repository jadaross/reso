import { avg, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getDb } from "@/lib/db";
import { outings, picks, ratings } from "@/lib/db/schema";
import { currentMember } from "@/lib/identity/guard";

import pageStyles from "../page.module.css";
import { AddPlaceButton } from "../timeline/add-place";
import styles from "./places.module.css";
import { YourPlaces, type YourPlace } from "./your-places";

/**
 * Your places: every Pick you have added, newest first, with chips for each
 * price and for the ones already drawn. Only your own, since everyone else's
 * stay secret until they come out of the draw.
 */
export default async function PlacesPage({
  params,
}: {
  params: Promise<{ secret: string }>;
}) {
  const { secret } = await params;
  const member = await currentMember();
  if (!member) redirect(`/g/${secret}`);

  const rows = await getDb()
    .select({
      id: picks.id,
      name: picks.name,
      tier: picks.tier,
      area: picks.address,
      link: picks.rawLink,
      drawnFor: outings.chosenDate,
      outingId: outings.id,
      average: avg(ratings.score),
    })
    .from(picks)
    .leftJoin(outings, eq(outings.drawnPickId, picks.id))
    .leftJoin(ratings, eq(ratings.outingId, outings.id))
    .where(eq(picks.memberId, member.id))
    .groupBy(picks.id, outings.id)
    .orderBy(desc(picks.createdAt), desc(picks.id));

  const places: YourPlace[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    tier: row.tier,
    area: row.area,
    link: row.link ?? "",
    been: row.outingId ? { day: row.drawnFor, average: row.average === null ? null : Number(row.average) } : null,
  }));

  return (
    <>
      <Link href={`/g/${secret}`} className={styles.back}>
        &lsaquo; Back
      </Link>
      <h1 className={pageStyles.title}>Your places</h1>
      <p className={styles.sub}>Newest first</p>
      <YourPlaces secret={secret} places={places} />
      <AddPlaceButton secret={secret} />
    </>
  );
}
