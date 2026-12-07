import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";

import { shortMonth } from "@/lib/cycle/announcement";
import { openOuting } from "@/lib/cycle/month-view";
import { getDb } from "@/lib/db";
import { draws, members, picks } from "@/lib/db/schema";
import { currentMember } from "@/lib/identity/guard";

import styles from "../../page.module.css";
import admin from "../admin.module.css";
import { AllPlaces, type AdminPlace } from "./all-places";

/**
 * Admin › All places: every Member's Picks by price, with who added each, so a
 * duplicate, a wrong price or a closed restaurant can be put right. The names
 * stay hidden until the Admin asks, so looking does not spoil the draw.
 */
export default async function AllPlacesPage({
  params,
}: {
  params: Promise<{ secret: string }>;
}) {
  const { secret } = await params;
  const member = await currentMember();
  if (!member) redirect(`/g/${secret}`);

  if (!member.isAdmin) {
    return (
      <>
        <h1 className={styles.title}>Not for you</h1>
        <p className={styles.lede}>Only the Admin can see everyone’s places.</p>
      </>
    );
  }

  const db = getDb();
  const [rows, drawnRows, open] = await Promise.all([
    db
      .select({
        id: picks.id,
        name: picks.name,
        tier: picks.tier,
        area: picks.address,
        who: members.name,
      })
      .from(picks)
      .innerJoin(members, eq(members.id, picks.memberId))
      .orderBy(asc(picks.name), asc(picks.createdAt)),
    db.selectDistinct({ pickId: draws.pickId }).from(draws),
    openOuting(),
  ]);

  const drawn = new Set(drawnRows.map((row) => row.pickId));
  const places: AdminPlace[] = rows.map((row) => ({ ...row, been: drawn.has(row.id) }));
  const next =
    open && open.kind !== "party" ? { tier: open.tier, month: shortMonth(open.month) } : null;

  return (
    <>
      <Link href={`/g/${secret}/admin`} className={admin.back}>
        &lsaquo; Admin
      </Link>
      <h1 className={styles.title}>All places</h1>
      <AllPlaces secret={secret} places={places} next={next} />
    </>
  );
}
