"use client";

import Link from "next/link";
import { useCallback, useState, useTransition } from "react";

import { formatPriceTier, TIER_ROTATION } from "@/lib/cycle/tier";
import type { PriceTier } from "@/lib/db/schema";

import { removePick } from "../places/pick-actions";
import { addedLine, QuickAdd, type AddedPick } from "./add-place-quick";
import { useToast } from "./add-place-toast";
import styles from "./draw-line.module.css";
import { Sheet } from "./sheet";

/**
 * "3 in the draw · Add a place", and the sheet it opens: the three tiers'
 * counts with this month's marked, the viewer's own Picks, and the quick add.
 *
 * Adds and removals show at once; the server's next render catches up behind.
 */
export function DrawButton({
  secret,
  monthName,
  tier,
  counts,
  mine,
}: {
  secret: string;
  monthName: string;
  tier: PriceTier;
  counts: Record<PriceTier, number>;
  mine: AddedPick[];
}) {
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<AddedPick[]>([]);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [toast, showToast] = useToast();

  const close = useCallback(() => setOpen(false), []);

  // The server's list, with this sheet's own adds and removals laid over it.
  const known = new Set(mine.map((pick) => pick.id));
  const fresh = added.filter((pick) => !known.has(pick.id) && !removed.has(pick.id));
  const gone = mine.filter((pick) => removed.has(pick.id));
  const yours = [...mine.filter((pick) => !removed.has(pick.id)), ...fresh];
  const shown: Record<PriceTier, number> = { ...counts };
  for (const pick of fresh) shown[pick.tier] += 1;
  for (const pick of gone) shown[pick.tier] = Math.max(shown[pick.tier] - 1, 0);

  const count = shown[tier];

  function onAdded(pick: AddedPick) {
    setAdded((current) => [...current, pick]);
    showToast(addedLine(pick));
  }

  function remove(pick: AddedPick) {
    setError(null);
    setRemoved((current) => new Set(current).add(pick.id));
    startTransition(async () => {
      let failure: string | null = null;
      try {
        const result = await removePick(secret, [pick.id]);
        if (!result.ok) failure = result.error;
      } catch {
        failure = "Couldn’t remove it. Try again.";
      }
      if (failure) {
        setError(failure);
        setRemoved((current) => {
          const next = new Set(current);
          next.delete(pick.id);
          return next;
        });
      }
    });
  }

  return (
    <>
      <button
        type="button"
        className={count === 0 ? `${styles.line} ${styles.warn}` : styles.line}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <span>
          <b>{count}</b> in the draw
        </span>
        <span className={styles.link}>Add a place</span>
      </button>

      <Sheet open={open} onClose={close} title="The draw">
        <p className={styles.quiet}>Only you see the places you add.</p>
        <div className={styles.tiers}>
          {TIER_ROTATION.map((each) => (
            <div key={each} className={each === tier ? `${styles.tier} ${styles.tierOn}` : styles.tier}>
              <b>{shown[each]}</b>
              {formatPriceTier(each)}
              {each === tier ? ` · ${monthName}` : null}
            </div>
          ))}
        </div>

        <h3 className={styles.section}>Yours</h3>
        {yours.length > 0 ? (
          <ul className={styles.list}>
            {yours.map((pick) => (
              <li key={pick.id} className={styles.row}>
                <div className={styles.rowName}>
                  {pick.name}
                  <small>{formatPriceTier(pick.tier)}</small>
                </div>
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={`Remove ${pick.name}`}
                  onClick={() => remove(pick)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.none}>None yet</p>
        )}
        <Link href={`/g/${secret}/places`} className={styles.seeAll} onClick={close}>
          See all yours
        </Link>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}

        <h3 className={styles.section}>Add a place</h3>
        <QuickAdd secret={secret} onAdded={onAdded} />
      </Sheet>

      {toast}
    </>
  );
}
