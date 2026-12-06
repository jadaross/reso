"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";

import { formatPriceTier, TIER_ROTATION } from "@/lib/cycle/tier";
import type { PriceTier } from "@/lib/db/schema";

import { quickAddPick } from "../places/pick-actions";
import styles from "./add-place.module.css";

export type AddedPick = { id: string; name: string; tier: PriceTier };

/** The toast after an add: "Brat is in the £££ draw". */
export function addedLine(pick: AddedPick): string {
  return `${pick.name} is in the ${formatPriceTier(pick.tier)} draw`;
}

/**
 * Quick add: one field and three prices. Tapping a price is the save.
 *
 * The field takes a name, a pasted Maps link, or both; the server splits them,
 * reads the link with lib/maps and keeps it verbatim on the Pick.
 */
export function QuickAdd({
  secret,
  autoFocus = false,
  onAdded,
}: {
  secret: string;
  autoFocus?: boolean;
  onAdded: (pick: AddedPick) => void;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const field = useRef<HTMLInputElement>(null);
  const errorId = useId();

  useEffect(() => {
    if (!autoFocus) return;
    // After the sheet has focused itself, so the field keeps the caret.
    const frame = requestAnimationFrame(() => field.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [autoFocus]);

  function add(tier: PriceTier) {
    if (!text.trim()) {
      field.current?.focus();
      return;
    }
    startTransition(async () => {
      try {
        const result = await quickAddPick(secret, text, tier);
        if (result.ok) {
          setText("");
          setError(null);
          onAdded(result.pick);
        } else {
          setError(result.error);
        }
      } catch {
        setError("Couldn’t add it. Try again.");
      }
    });
  }

  return (
    <div className={styles.quick}>
      <input
        ref={field}
        className={styles.field}
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Name, or paste a Google Maps link"
        aria-label="Name, or paste a Google Maps link"
        aria-describedby={error ? errorId : undefined}
        autoComplete="off"
        autoCapitalize="words"
        enterKeyHint="done"
        maxLength={2000}
      />
      <div className={styles.prices} role="group" aria-label="Add it at">
        {TIER_ROTATION.map((tier) => (
          <button
            key={tier}
            type="button"
            className={styles.price}
            disabled={pending}
            onClick={() => add(tier)}
          >
            {formatPriceTier(tier)}
          </button>
        ))}
      </div>
      {error ? (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
