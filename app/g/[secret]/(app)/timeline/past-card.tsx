"use client";

import { useId, useState, useTransition } from "react";

import { shortDate } from "@/lib/cycle/announcement";
import { starRow } from "@/lib/cycle/timeline";
import type { PastData } from "@/lib/cycle/timeline-load";

import { rateVisit } from "../rating-actions";
import styles from "./timeline.module.css";

/**
 * A finished dinner. For someone who went and has not rated it, a rate card:
 * five stars, and once one is tapped (which saves it) a note and Done. Otherwise
 * a stub: the place, the night, the group's average and yours; tap it open for
 * everyone's stars and notes.
 */
export function PastCard({
  data,
  secret,
  rate,
}: {
  data: PastData;
  secret: string;
  /** Start as a rate card. */
  rate: boolean;
}) {
  const [mode, setMode] = useState<"rate" | "stub">(rate ? "rate" : "stub");
  const [score, setScore] = useState(data.mine?.score ?? 0);
  const [note, setNote] = useState(data.mine?.note ?? "");
  const [savedNote, setSavedNote] = useState(data.mine?.note ?? "");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const listId = useId();

  function star(n: number) {
    const before = score;
    setScore(n);
    startTransition(async () => {
      const result = await rateVisit(secret, data.outingId, n, savedNote);
      if (result.ok) setError(null);
      else {
        setScore(before);
        setError(result.error ?? "That didn’t save.");
      }
    });
  }

  function done() {
    const trimmed = note.trim().slice(0, 280);
    if (trimmed === savedNote.trim()) {
      setMode("stub");
      return;
    }
    setMode("stub");
    startTransition(async () => {
      const result = await rateVisit(secret, data.outingId, score, trimmed);
      if (result.ok) {
        setSavedNote(trimmed);
        setError(null);
      } else {
        setMode("rate");
        setError(result.error ?? "That didn’t save.");
      }
    });
  }

  const sub = `${shortDate(data.chosenDate)}${data.area ? ` · ${data.area}` : ""}`;

  if (mode === "rate") {
    return (
      <div className={`${styles.card} ${styles.ask}`}>
        <div className={styles.ratePlace}>{data.place}</div>
        <div className={styles.sub}>{sub}</div>
        <div className={styles.stars} role="group" aria-label={`Rate ${data.place}`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${n} of 5`}
              aria-pressed={score === n}
              className={n <= score ? styles.lit : undefined}
              disabled={pending && score === 0}
              onClick={() => star(n)}
            >
              {n <= score ? "★" : "☆"}
            </button>
          ))}
        </div>
        {score > 0 ? (
          <form
            className={styles.noteRow}
            onSubmit={(event) => {
              event.preventDefault();
              done();
            }}
          >
            <input
              aria-label="Note"
              type="text"
              enterKeyHint="done"
              maxLength={280}
              placeholder="Add a note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <button type="submit" className={`${styles.btn} ${styles.amber}`}>
              Done
            </button>
          </form>
        ) : null}
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  const myScore = score > 0 ? score : null;
  const you = myScore ? `You ★ ${myScore}` : data.attended ? "Not rated" : "You didn’t go";

  return (
    <div className={styles.card}>
      <button
        type="button"
        className={styles.stub}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((current) => !current)}
      >
        <span className={styles.stubGrid}>
          <span className={styles.ratePlace}>{data.place}</span>
          <span className={styles.sub}>
            {shortDate(data.chosenDate)} · {data.went} went
          </span>
          <span className={styles.average}>
            {data.average !== null ? data.average.toFixed(1) : "–"}
            <small> ★</small>
          </span>
          <span className={styles.you}>{you}</span>
        </span>
      </button>
      {open ? (
        <dl id={listId} className={styles.people}>
          {data.people.map((person, index) => (
            <PersonLine key={`${person.name}-${index}`} person={person} />
          ))}
        </dl>
      ) : null}
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function PersonLine({ person }: { person: PastData["people"][number] }) {
  if (person.score === null) {
    return (
      <>
        <dt className={styles.quiet}>{person.name}</dt>
        <dd className={styles.quiet}>{person.went ? "no stars" : "didn’t go"}</dd>
      </>
    );
  }
  return (
    <>
      <dt>{person.name}</dt>
      <dd className={styles.peopleStars} aria-label={`${person.score} of 5`}>
        {starRow(person.score)}
      </dd>
      {person.note ? <dd className={styles.personNote}>{person.note}</dd> : null}
    </>
  );
}
