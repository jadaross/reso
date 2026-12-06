"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { shortDate } from "@/lib/cycle/announcement";
import { calendarGrid, type DayString, type MonthString } from "@/lib/cycle/dates";
import {
  bestNight,
  freeWithMine,
  listNames,
  nightsInfo,
  notInYet,
  RING_FROM,
  waitingLine,
  type Person,
} from "@/lib/cycle/nights";
import type { MonthChoice } from "@/lib/db/schema";

import { saveDatesAction } from "../dates/dates-actions";
import styles from "./nights-card.module.css";
import { VoteBlock } from "./vote-block";

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];
const MAX_DOTS = 6;

/**
 * One month's nights, inline on the timeline.
 *
 * A tap lands on screen at once and is saved straight away as the month's whole
 * answer, so a burst of taps can never leave a day the Member did not choose.
 * While one save is on its way, later taps wait and only the newest goes next.
 */
export function NightsCard({
  secret,
  month,
  today,
  open,
  me,
  people,
  free,
  vote,
}: {
  secret: string;
  month: MonthString;
  today: DayString;
  open: boolean;
  me: string;
  people: Person[];
  free: Record<DayString, string[]>;
  vote: { mine: MonthChoice | null; voted: number } | null;
}) {
  const [mine, setMine] = useState<Set<DayString>>(
    () => new Set(Object.keys(free).filter((day) => free[day].includes(me))),
  );
  const [shown, setShown] = useState<DayString | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const committed = useRef<DayString[]>([...mine].sort());
  const sending = useRef(false);
  const queued = useRef<DayString[] | null>(null);

  function send(days: DayString[]) {
    if (sending.current) {
      queued.current = days;
      return;
    }
    sending.current = true;
    startTransition(async () => {
      let ok = false;
      try {
        const result = await saveDatesAction(secret, [{ month, days }]);
        ok = result.ok;
        setFailed(result.ok ? null : result.error);
      } catch {
        setFailed("Couldn’t save. Try again.");
      }
      sending.current = false;
      if (ok) committed.current = days;
      const next = queued.current;
      queued.current = null;
      if (next) send(next);
      else if (!ok) setMine(new Set(committed.current));
    });
  }

  // A tapped day is shown on its own line for a moment, then the line goes
  // back to just the best night, so a phone never keeps an old tap up.
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (tapTimer.current) clearTimeout(tapTimer.current);
  }, []);

  function toggle(day: DayString) {
    const next = new Set(mine);
    if (next.has(day)) next.delete(day);
    else next.add(day);
    setMine(next);
    setShown(day);
    if (tapTimer.current) clearTimeout(tapTimer.current);
    tapTimer.current = setTimeout(() => setShown(null), 3000);
    send([...next].sort());
  }

  const merged = freeWithMine(month, free, me, mine);
  const best = bestNight(month, merged);
  const ring = best && best.count >= RING_FROM ? best.day : null;
  const info = nightsInfo(best, shown, merged, people);
  const ask = open && mine.size === 0;

  return (
    <div className={ask ? `${styles.card} ${styles.ask}` : styles.card}>
      {ask ? <h3 className={styles.heading}>Which nights are you free?</h3> : null}

      <div
        className={styles.grid}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setShown(null);
        }}
      >
        {WEEK.map((letter, index) => (
          <span key={index} className={styles.weekday} aria-hidden="true">
            {letter}
          </span>
        ))}
        {calendarGrid(month).map((day, index) => {
          if (!day) return <span key={`blank-${index}`} aria-hidden="true" />;
          const count = merged[day]?.length ?? 0;
          const on = mine.has(day);
          const past = day < today;
          const classes = [styles.day];
          if (on) classes.push(styles.on);
          if (day === ring) classes.push(styles.best);
          if (past) classes.push(styles.past);
          return (
            <button
              key={day}
              type="button"
              className={classes.join(" ")}
              aria-pressed={on}
              aria-label={`${shortDate(day)}, ${count} free`}
              disabled={past}
              onClick={() => toggle(day)}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") setShown(day);
              }}
            >
              {Number(day.slice(8))}
              <span className={styles.dots} aria-hidden="true">
                {Array.from({ length: Math.min(count, MAX_DOTS) }, (_, dot) => (
                  <i key={dot} />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      {info.best || info.looking || open || failed ? (
        <div className={styles.info} aria-live="polite">
          {info.best ? (
            <div>
              Best so far: <b>{shortDate(info.best.day)}</b>
              <br />
              <span className={styles.names}>{listNames(info.best.names)}</span>
            </div>
          ) : null}
          {info.looking ? (
            <div className={styles.looking}>
              {shortDate(info.looking.day)}:{" "}
              {info.looking.names.length ? listNames(info.looking.names) : "nobody yet"}
            </div>
          ) : null}
          {open ? (
            <div className={styles.wait}>{waitingLine(notInYet(month, merged, people))}</div>
          ) : null}
          {failed ? (
            <div className={styles.error} role="alert">
              {failed}
            </div>
          ) : null}
        </div>
      ) : null}

      {vote ? (
        <VoteBlock
          secret={secret}
          initial={vote.mine}
          voted={vote.voted}
          members={people.length}
        />
      ) : null}
    </div>
  );
}
