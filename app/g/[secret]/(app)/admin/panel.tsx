"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { monthName } from "@/lib/cycle/announcement";
import { drawAgainLabel, tierHeading, tierUndo } from "@/lib/cycle/override";
import { formatPriceTier } from "@/lib/cycle/tier";
import type { MonthChoice, PriceTier } from "@/lib/db/schema";

import {
  addMember,
  archiveMember,
  restoreMember,
  clearTierOverride,
  closeEarly,
  letVoteDecide,
  overrideChosenDate,
  overrideTier,
  reroll,
  rotateGroupLink,
  sendTestPush,
  tellEveryone,
  unbook,
  type AdminResult,
} from "./admin-actions";
import styles from "./admin.module.css";

export type PanelOuting = {
  id: string;
  month: string;
  tier: PriceTier;
  kind: "restaurant" | "party";
  status: "open" | "announced" | "done";
  chosenDate: string | null;
  chosenDateOverridden: boolean;
  tierOverridden: boolean;
  /** What the rota or the vote decided, which an override is sitting on top of. */
  baseline: { source: "rota" | "vote"; label: string };
  /** The night the tally currently leads with, written the way dates are. */
  leader: string | null;
  /** The Drawn Pick's name, once there is one. */
  place: string | null;
  booked: boolean;
  rerolled: boolean;
  topDays: { day: string; count: number; label: string }[];
  emptyTier: boolean;
};

export type PanelProps = {
  secret: string;
  people: {
    id: string;
    name: string;
    isAdmin: boolean;
    firstClaimedAt: Date | null;
  }[];
  /** The settled dinner first, then the open month. */
  outings: PanelOuting[];
  archived: { id: string; name: string }[];
  /** How many reminders are switched on, of how many. */
  reminders: { on: number; total: number };
  /** Every Pick, and how many of them have been drawn. */
  places: { inDraw: number; been: number };
};

const STATUS_WORD = { open: "open", announced: "settled", done: "done" } as const;

export function Panel({ secret, people, outings, archived, reminders, places }: PanelProps) {
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<AdminResult>) {
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        setNote(result.note ?? "Done.");
        setError(null);
      } else {
        setError(result.error);
        setNote(null);
      }
    });
  }

  return (
    <>
      {note ? <p className={styles.note}>{note}</p> : null}
      {error ? <p className={styles.error}>{error}</p> : null}

      <section className={styles.section}>
        <h2 className={styles.heading}>Who&rsquo;s in</h2>
        <form
          className={styles.addRow}
          action={(formData) => {
            const name = String(formData.get("name") ?? "");
            run(() => addMember(secret, name));
          }}
        >
          <input
            name="name"
            className={styles.field}
            placeholder="Add someone by name"
            autoComplete="off"
            maxLength={40}
          />
          <button type="submit" disabled={pending}>
            Add
          </button>
        </form>

        <ul className={styles.people}>
          {people.map((person) => (
            <li key={person.id}>
              <span>
                {person.name}
                {person.isAdmin ? <em className={styles.tag}>admin</em> : null}
                {!person.firstClaimedAt ? (
                  <em className={styles.pending}>not opened yet</em>
                ) : null}
              </span>
              {!person.isAdmin ? (
                <button
                  type="button"
                  className={styles.quiet}
                  disabled={pending}
                  onClick={() => run(() => archiveMember(secret, person.id))}
                >
                  Archive
                </button>
              ) : null}
            </li>
          ))}
        </ul>
        {archived.length > 0 ? (
          <details className={styles.archived}>
            <summary>Archived</summary>
            <ul className={styles.people}>
              {archived.map((person) => (
                <li key={person.id}>
                  <span>{person.name}</span>
                  <button
                    type="button"
                    className={styles.quiet}
                    disabled={pending}
                    onClick={() => run(() => restoreMember(secret, person.id))}
                  >
                    Restore
                  </button>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </section>

      {outings.map((outing) => {
        const { topDays, emptyTier } = outing;
        return (
        <section key={outing.id} className={styles.section}>
          <h2 className={styles.heading}>
            {monthName(outing.month)}{" "}
            <em className={styles.status}>{STATUS_WORD[outing.status]}</em>
          </h2>
          <div className={styles.override}>
            <span className={styles.label}>
              {tierHeading(outing.baseline.source, outing.baseline.label)}
            </span>
            <div className={styles.choices}>
              {(["low", "medium", "high", "party"] as const).map((choice) => {
                const current: MonthChoice =
                  outing.kind === "party" ? "party" : outing.tier;
                return (
                  <button
                    key={choice}
                    type="button"
                    disabled={pending}
                    className={choice === current ? styles.chosen : undefined}
                    onClick={() => run(() => overrideTier(secret, outing.id, choice))}
                  >
                    {choice === "party" ? "Dinner party" : formatPriceTier(choice)}
                  </button>
                );
              })}
            </div>
            {outing.tierOverridden ? (
              <button
                type="button"
                className={styles.back}
                disabled={pending}
                onClick={() => run(() => clearTierOverride(secret, outing.id))}
              >
                {tierUndo(outing.baseline.source)}
              </button>
            ) : null}
          </div>

          {topDays.length > 0 || outing.chosenDateOverridden ? (
            <div className={styles.override}>
              <span className={styles.label}>
                {outing.leader ? `Vote leads ${outing.leader}` : "Vote leads"}
              </span>
              <span className={styles.label}>Pin a night</span>
              {topDays.length > 0 ? (
                <div className={styles.choices}>
                  {topDays.map((day) => (
                    <button
                      key={day.day}
                      type="button"
                      disabled={pending}
                      className={
                        outing.chosenDateOverridden && day.day === outing.chosenDate
                          ? styles.chosen
                          : undefined
                      }
                      onClick={() =>
                        run(() => overrideChosenDate(secret, outing.id, day.day))
                      }
                    >
                      {day.label} <em>{day.count}</em>
                    </button>
                  ))}
                </div>
              ) : null}
              <button
                type="button"
                className={styles.back}
                disabled={pending || !outing.chosenDateOverridden}
                onClick={() => run(() => letVoteDecide(secret, outing.id))}
              >
                Let the vote decide
              </button>
            </div>
          ) : null}

          {emptyTier ? (
            <p className={styles.warn}>
              Nothing in this month&rsquo;s tier, so there is nothing to draw. Add a
              restaurant or change the tier.
            </p>
          ) : null}

          <div className={styles.buttons}>
            {outing.status === "open" ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => closeEarly(secret, outing.id))}
              >
                Close now and draw
              </button>
            ) : null}

            {outing.status !== "open" && outing.kind !== "party" && !outing.rerolled ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => reroll(secret, outing.id))}
              >
                {outing.booked && outing.place ? drawAgainLabel(outing.place) : "Draw again"}
              </button>
            ) : null}

            {outing.rerolled && outing.kind !== "party" ? (
              <span className={styles.hint}>
                Already redrawn once this month.
              </span>
            ) : null}
            {outing.status === "announced" &&
            outing.kind !== "party" &&
            !(outing.booked && outing.place && !outing.rerolled) ? (
              <span className={styles.hint}>
                {outing.booked ? "Table booked." : "Table not booked yet."}
              </span>
            ) : null}

            {outing.status === "announced" && outing.kind !== "party" && outing.booked ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => unbook(secret, outing.id))}
              >
                Not booked after all
              </button>
            ) : null}
          </div>
        </section>
        );
      })}

      <section className={styles.section}>
        <h2 className={styles.heading}>Places</h2>
        <Link href={`/g/${secret}/admin/places`} className={styles.link}>
          <span>
            All places
            <small>
              {places.inDraw} in the draw · {places.been} been
            </small>
          </span>
          <span aria-hidden="true">&rsaquo;</span>
        </Link>
      </section>

      <section className={styles.section}>
        <h2 className={styles.heading}>Messages</h2>
        <Link href={`/g/${secret}/admin/reminders`} className={styles.link}>
          <span>
            Reminders
            <small>
              {reminders.on} of {reminders.total} on
            </small>
          </span>
          <span aria-hidden="true">&rsaquo;</span>
        </Link>
      </section>

      <section className={styles.section}>
        <h2 className={styles.heading}>Tell everyone</h2>
        <p className={styles.hint}>
          A one-off note to every phone with notifications on. Goes the moment you tap Send.
        </p>
        <form
          className={styles.addRow}
          action={(formData) => {
            const text = String(formData.get("text") ?? "");
            run(() => tellEveryone(secret, text));
          }}
        >
          <input
            name="text"
            className={styles.field}
            placeholder="Bring cash, the card machine is broken"
            maxLength={200}
            autoComplete="off"
          />
          <button type="submit" disabled={pending}>
            Send
          </button>
        </form>
      </section>

      <section className={styles.section}>
        <h2 className={styles.heading}>Notifications</h2>
        <p className={styles.hint}>Goes to your phones only.</p>
        <div className={styles.buttons}>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => sendTestPush(secret))}
          >
            Send myself a test
          </button>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.heading}>The link</h2>
        <p className={styles.hint}>
          Shuts out anyone who hasn&rsquo;t opened Reso yet. Phones already signed
          in stay signed in.
        </p>
        <button
          type="button"
          className={styles.danger}
          disabled={pending}
          onClick={() => run(() => rotateGroupLink(secret))}
        >
          Rotate the group link
        </button>
      </section>
    </>
  );
}
