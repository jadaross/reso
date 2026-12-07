"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { getDb } from "@/lib/db";
import { draws, picks, type PriceTier } from "@/lib/db/schema";
import { currentMember } from "@/lib/identity/guard";
import { isFetchableUrl } from "@/lib/maps/parse";
import { splitQuickAdd } from "@/lib/maps/quick-add";
import { resolvePlaceLink } from "@/lib/maps/resolve";

const TIERS: PriceTier[] = ["low", "medium", "high"];

export type AddResult = { ok: true; note?: string } | { ok: false; error: string };

/**
 * Add a Pick.
 *
 * Two people adding the same restaurant make two Picks and are never merged: that
 * is the whole voting mechanism. Two tickets in the Draw is what "we both want to
 * go here" means.
 *
 * A link is a bonus, never a requirement. Whatever the parse yields is stored
 * alongside the typed name, and a link that cannot be read is kept verbatim so it
 * can be retried later rather than thrown away.
 */
export async function addPick(formData: FormData): Promise<AddResult> {
  const member = await currentMember();
  if (!member) return { ok: false, error: "Pick your name first." };

  const secret = String(formData.get("secret") ?? "");
  const stored = await storePick(
    member.id,
    String(formData.get("name") ?? ""),
    String(formData.get("link") ?? ""),
    String(formData.get("tier") ?? ""),
  );
  if (!stored.ok) return stored;

  revalidatePath(`/g/${secret}/places`);
  revalidatePath(`/g/${secret}`);
  return stored.note ? { ok: true, note: stored.note } : { ok: true };
}

export type QuickAddResult =
  | { ok: true; pick: { id: string; name: string; tier: PriceTier } }
  | { ok: false; error: string };

/**
 * The timeline's quick add: one field and a price.
 *
 * The field is a name, a pasted Maps link, or both shared together; tapping a
 * price is the save. Everything after the split is the same as `addPick`.
 */
export async function quickAddPick(
  secret: string,
  text: string,
  tier: PriceTier,
): Promise<QuickAddResult> {
  const member = await currentMember();
  if (!member) return { ok: false, error: "Pick your name first." };
  if (typeof text !== "string") {
    return { ok: false, error: "Give it a name, or paste a link." };
  }

  const { name, link } = splitQuickAdd(text);
  const stored = await storePick(member.id, name, link, String(tier));
  if (!stored.ok) return stored;

  revalidatePath(`/g/${secret}`);
  revalidatePath(`/g/${secret}/places`);
  return { ok: true, pick: stored.pick };
}

type Stored =
  | { ok: true; pick: { id: string; name: string; tier: PriceTier }; note?: string }
  | { ok: false; error: string };

async function storePick(
  memberId: string,
  typedRaw: string,
  linkRaw: string,
  tier: string,
): Promise<Stored> {
  const typed = typedRaw.trim();
  const link = linkRaw.trim();

  if (!TIERS.includes(tier as PriceTier)) {
    return { ok: false, error: "Pick cheap, middling or expensive." };
  }
  if (!typed && !link) {
    return { ok: false, error: "Give it a name, or paste a link." };
  }

  const parsed = link && isFetchableUrl(link) ? await resolvePlaceLink(link) : null;

  const name = typed || parsed?.name;
  if (!name) {
    return {
      ok: false,
      error: "That link gave us nothing to go on. Type the name as well.",
    };
  }

  const [row] = await getDb()
    .insert(picks)
    .values({
      memberId,
      name,
      tier: tier as PriceTier,
      rawLink: link || null,
      linkSource: parsed?.source ?? "unknown",
      linkStatus: !link ? "none" : parsed ? "resolved" : "unresolved",
      resolvedName: parsed?.name ?? null,
      address: parsed?.address ?? null,
      lat: parsed?.lat ?? null,
      lng: parsed?.lng ?? null,
      externalPlaceId: parsed?.externalPlaceId ?? null,
    })
    .returning({ id: picks.id, name: picks.name, tier: picks.tier });

  const pick = { id: row.id, name: row.name, tier: row.tier };
  if (link && !parsed) {
    return { ok: true, pick, note: "We couldn't read that link, so we kept your name." };
  }
  if (parsed && !parsed.address) {
    return { ok: true, pick, note: "Google links don't carry an address. You can add one." };
  }
  return { ok: true, pick };
}

/**
 * Anyone can correct anyone's tier: one person's guess should not be permanent.
 *
 * Takes every Pick for the restaurant, not one, because the list shows a place once
 * however many people added it, and moving only half of them to another tier would
 * split the same restaurant across two sections.
 */
export async function setTier(
  secret: string,
  pickIds: string[],
  tier: PriceTier,
): Promise<void> {
  const member = await currentMember();
  if (!member || !TIERS.includes(tier) || pickIds.length === 0) return;

  await getDb().update(picks).set({ tier }).where(inArray(picks.id, pickIds));
  revalidatePath(`/g/${secret}/places`);
}

/** Fill in an address a Google link never carried. Also anyone's to do. */
export async function setAddress(
  secret: string,
  pickIds: string[],
  address: string,
): Promise<void> {
  const member = await currentMember();
  if (!member || pickIds.length === 0) return;

  const trimmed = address.trim();
  await getDb()
    .update(picks)
    .set({ address: trimmed || null })
    .where(inArray(picks.id, pickIds));
  revalidatePath(`/g/${secret}/places`);
}

/**
 * Try a stored link again.
 *
 * Every failed parse keeps the raw link precisely so this is possible: these are
 * undocumented endpoints and a failure is as likely to be a bad minute as a bad
 * link. Nothing is overwritten unless the retry actually yields something.
 */
export async function retryLink(
  secret: string,
  pickIds: string[],
): Promise<{ ok: boolean; note: string }> {
  const member = await currentMember();
  if (!member || pickIds.length === 0) {
    return { ok: false, note: "Pick your name first." };
  }

  const db = getDb();
  const [pick] = await db
    .select({ rawLink: picks.rawLink })
    .from(picks)
    .where(inArray(picks.id, pickIds))
    .limit(1);

  if (!pick?.rawLink) return { ok: false, note: "There is no link to retry." };

  const parsed = isFetchableUrl(pick.rawLink)
    ? await resolvePlaceLink(pick.rawLink)
    : null;

  if (!parsed) {
    return { ok: false, note: "Still no luck. The link may have expired." };
  }

  await db
    .update(picks)
    .set({
      linkSource: parsed.source,
      linkStatus: "resolved",
      resolvedName: parsed.name,
      address: parsed.address,
      lat: parsed.lat,
      lng: parsed.lng,
      externalPlaceId: parsed.externalPlaceId,
    })
    .where(inArray(picks.id, pickIds));

  revalidatePath(`/g/${secret}/places`);
  return {
    ok: true,
    note: parsed.address ? "Got it." : "Got the place, but no address.",
  };
}

export type RemoveResult = { ok: true } | { ok: false; error: string };

/**
 * Take your own Pick off the list.
 *
 * Only your own: the list shows a place once however many people want it, but
 * each Pick is one person's ticket and nobody hands in someone else's. A Pick
 * that has already been drawn stays, because the history of where the Group went
 * hangs off it — the row is what the Reveal and the Visit name.
 */
export async function removePick(
  secret: string,
  pickIds: string[],
): Promise<RemoveResult> {
  const member = await currentMember();
  if (!member) return { ok: false, error: "Pick your name first." };
  if (pickIds.length === 0) return { ok: true };

  const db = getDb();
  const mine = and(inArray(picks.id, pickIds), eq(picks.memberId, member.id));

  const drawn = await db
    .select({ pickId: draws.pickId })
    .from(draws)
    .innerJoin(picks, eq(picks.id, draws.pickId))
    .where(mine)
    .limit(1);

  if (drawn.length > 0) {
    return {
      ok: false,
      error: "This one has been drawn before, so it stays for the history.",
    };
  }

  await db.delete(picks).where(mine);
  revalidatePath(`/g/${secret}/places`);
  revalidatePath(`/g/${secret}`);
  return { ok: true };
}

export type EditResult =
  | { ok: true; pick: { id: string; name: string; tier: PriceTier; area: string | null } }
  | { ok: false; error: string };

/**
 * Change one of your own Picks from Your places: its name, its link, its price.
 *
 * Only your own, and only one never drawn: a drawn Pick is what a Visit names.
 * A changed link is read again the way an add reads it, and kept verbatim if it
 * cannot be; an unchanged one is left alone.
 */
export async function editPick(
  secret: string,
  pickId: string,
  edit: { name: string; link: string; tier: PriceTier },
): Promise<EditResult> {
  const member = await currentMember();
  if (!member) return { ok: false, error: "Pick your name first." };
  if (!TIERS.includes(edit.tier)) {
    return { ok: false, error: "Pick cheap, middling or expensive." };
  }

  const db = getDb();
  const mine = and(eq(picks.id, pickId), eq(picks.memberId, member.id));
  const [current] = await db
    .select({ rawLink: picks.rawLink, address: picks.address })
    .from(picks)
    .where(mine)
    .limit(1);
  if (!current) return { ok: false, error: "That place isn’t yours to change." };

  const drawn = await db
    .select({ pickId: draws.pickId })
    .from(draws)
    .where(eq(draws.pickId, pickId))
    .limit(1);
  if (drawn.length > 0) {
    return { ok: false, error: "This one has been drawn, so it stays as it was." };
  }

  const name = edit.name.trim();
  const link = edit.link.trim();
  if (!name) return { ok: false, error: "Give it a name." };

  let changes: Partial<typeof picks.$inferInsert> = { name, tier: edit.tier };
  let address = current.address;
  if (link !== (current.rawLink ?? "")) {
    const parsed = link && isFetchableUrl(link) ? await resolvePlaceLink(link) : null;
    address = parsed?.address ?? null;
    changes = {
      ...changes,
      rawLink: link || null,
      linkSource: parsed?.source ?? "unknown",
      linkStatus: !link ? "none" : parsed ? "resolved" : "unresolved",
      resolvedName: parsed?.name ?? null,
      address,
      lat: parsed?.lat ?? null,
      lng: parsed?.lng ?? null,
      externalPlaceId: parsed?.externalPlaceId ?? null,
    };
  }

  await db.update(picks).set(changes).where(mine);
  revalidatePath(`/g/${secret}/places`);
  revalidatePath(`/g/${secret}`);
  return { ok: true, pick: { id: pickId, name, tier: edit.tier, area: address } };
}
