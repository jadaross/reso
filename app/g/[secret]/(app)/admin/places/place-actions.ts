"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { getDb } from "@/lib/db";
import { draws, picks, type PriceTier } from "@/lib/db/schema";
import { requireAdmin } from "@/lib/identity/guard";

const TIERS: PriceTier[] = ["low", "medium", "high"];

export type PlaceResult = { ok: true } | { ok: false; error: string };

function refresh(secret: string) {
  revalidatePath(`/g/${secret}`);
  revalidatePath(`/g/${secret}/places`);
  revalidatePath(`/g/${secret}/admin`);
  revalidatePath(`/g/${secret}/admin/places`);
}

async function wasDrawn(pickId: string): Promise<boolean> {
  const rows = await getDb()
    .select({ pickId: draws.pickId })
    .from(draws)
    .where(eq(draws.pickId, pickId))
    .limit(1);
  return rows.length > 0;
}

/**
 * The Admin fixing anyone's Pick: a misspelt name, or a price that sends a cheap
 * place to an expensive month. A drawn Pick is left as it was, since a Visit
 * names it.
 */
export async function adminEditPick(
  secret: string,
  pickId: string,
  edit: { name: string; tier: PriceTier },
): Promise<PlaceResult> {
  await requireAdmin();
  const name = edit.name.trim();
  if (!name) return { ok: false, error: "Give it a name." };
  if (!TIERS.includes(edit.tier)) return { ok: false, error: "Pick a price." };
  if (await wasDrawn(pickId)) {
    return { ok: false, error: "This one has been drawn, so it stays as it was." };
  }

  await getDb().update(picks).set({ name, tier: edit.tier }).where(eq(picks.id, pickId));
  refresh(secret);
  return { ok: true };
}

/**
 * Take a Pick out of the draw: somewhere that has closed, or the same person's
 * place twice. A drawn Pick stays for the history.
 */
export async function adminRemovePick(secret: string, pickId: string): Promise<PlaceResult> {
  await requireAdmin();
  if (await wasDrawn(pickId)) {
    return { ok: false, error: "This one has been drawn before, so it stays for the history." };
  }

  await getDb().delete(picks).where(eq(picks.id, pickId));
  refresh(secret);
  return { ok: true };
}
