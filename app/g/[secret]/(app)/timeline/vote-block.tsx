"use client";

import { useState, useTransition } from "react";

import { CHOICES } from "@/lib/cycle/month-choice";
import { formatPriceTier } from "@/lib/cycle/tier";
import type { MonthChoice } from "@/lib/db/schema";

import { castVoteAction } from "../vote-actions";
import styles from "./vote-block.module.css";

const LABEL: Record<MonthChoice, string> = {
  low: formatPriceTier("low"),
  medium: formatPriceTier("medium"),
  high: formatPriceTier("high"),
  party: "Party",
};

/**
 * The Month Vote, inline under the month it decides. Tap to vote, tap the same
 * choice again to take the vote back. The count moves with the tap.
 */
export function VoteBlock({
  secret,
  initial,
  voted,
  members,
}: {
  secret: string;
  initial: MonthChoice | null;
  voted: number;
  members: number;
}) {
  const [mine, setMine] = useState<MonthChoice | null>(initial);
  const [saved, setSaved] = useState<MonthChoice | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const count = voted - (initial ? 1 : 0) + (mine ? 1 : 0);

  function pick(choice: MonthChoice) {
    const next = mine === choice ? null : choice;
    setMine(next);
    startTransition(async () => {
      try {
        const result = await castVoteAction(secret, next);
        if (result.ok) {
          setSaved(next);
          setError(null);
        } else {
          setMine(saved);
          setError(result.error);
        }
      } catch {
        setMine(saved);
        setError("Couldn’t save. Try again.");
      }
    });
  }

  return (
    <div className={styles.vote}>
      <h3 className={styles.heading}>What kind of month?</h3>
      <div className={styles.choices} role="group" aria-label="What kind of month?">
        {CHOICES.map((choice) => (
          <button
            key={choice}
            type="button"
            className={mine === choice ? `${styles.choice} ${styles.chosen}` : styles.choice}
            aria-pressed={mine === choice}
            onClick={() => pick(choice)}
          >
            {LABEL[choice]}
          </button>
        ))}
      </div>
      <p className={styles.voted}>
        {Math.max(count, 0)} of {members} voted
      </p>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
