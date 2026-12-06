"use client";

import { useCallback, useId, useState, useTransition } from "react";

import { shortDate } from "@/lib/cycle/announcement";
import { headcount, memberOnDate, type NightAnswer } from "@/lib/cycle/booking";
import {
  DEFAULT_TABLE_TIME,
  formatTime,
  inDaysLabel,
  shortTime,
  TABLE_TIMES,
  ticketTag,
} from "@/lib/cycle/timeline";
import type { TicketData } from "@/lib/cycle/timeline-load";
import { formatPriceTier } from "@/lib/cycle/tier";

import { markBooked, setGoing, setPlusOne } from "../going-actions";
import { ShareSheet } from "./share-sheet";
import styles from "./timeline.module.css";

type Booking = { by: string; time: string | null; size: number | null };

/**
 * The bone ticket for a drawn month: when, where, whose pick, the booking, and
 * who is going.
 *
 * A tap is drawn at once from the days this Member already marked; the server
 * writes the same Availability the calendar reads, then the page catches up.
 * The server's answer replaces the local guess whenever it changes, without
 * remounting, so an open sheet or a half-chosen booking time survives it.
 */
export function TicketCard({
  data,
  today,
  secret,
  viewerName,
}: {
  data: TicketData;
  today: string;
  secret: string;
  viewerName: string;
}) {
  const chosenDate = data.chosenDate!;
  const myServerSeat = data.seats.find((seat) => seat.id === data.viewerId);
  const serverKey = `${data.viewerDays.join(",")}|${myServerSeat?.plusOne ? 1 : 0}|${data.bookedBy ?? ""}`;

  const [seen, setSeen] = useState(serverKey);
  const [days, setDays] = useState(data.viewerDays);
  const [bringing, setBringing] = useState(Boolean(myServerSeat?.plusOne));
  const [localBooking, setLocalBooking] = useState<Booking | null>(null);
  if (seen !== serverKey) {
    setSeen(serverKey);
    setDays(data.viewerDays);
    setBringing(Boolean(myServerSeat?.plusOne));
    if (data.bookedBy) setLocalBooking(null);
  }

  // "Can't make it" with no nights marked has nothing to drop, so the server
  // still reads "Not said". Shown as can't for as long as this page is open.
  const [saidCant, setSaidCant] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [booking, setBooking] = useState<{ time: string; size: number } | null>(null);
  const [share, setShare] = useState<{ open: boolean; justBooked: boolean }>({
    open: false,
    justBooked: false,
  });
  const closeShare = useCallback(() => setShare({ open: false, justBooked: false }), []);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const party = data.kind === "party";
  const mine: NightAnswer = memberOnDate(days, chosenDate);
  const answer: NightAnswer = mine === "unanswered" && saidCant ? "cant" : mine;
  const plusOne = answer === "going" && bringing;
  const seats = data.seats.map((seat) =>
    seat.id === data.viewerId ? { ...seat, answer, plusOne } : seat,
  );
  const heads = headcount(
    seats.filter((s) => s.answer === "going").map((s) => s.id),
    seats.filter((s) => s.plusOne).map((s) => s.id),
  );

  const booked: Booking | null = data.bookedBy
    ? { by: data.bookedBy, time: data.bookedTime, size: data.bookedFor }
    : localBooking;

  function run(undo: () => void, action: () => Promise<{ ok: boolean; error?: string }>) {
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        setError(null);
        return;
      }
      undo();
      setError(result.error ?? "That didn’t save.");
    });
  }

  function go() {
    if (pending) return;
    setChoosing(false);
    if (answer === "going") return;
    const before = { days, saidCant };
    setSaidCant(false);
    setDays(days.includes(chosenDate) ? days : [...days, chosenDate]);
    run(
      () => {
        setDays(before.days);
        setSaidCant(before.saidCant);
      },
      () => setGoing(secret, data.outingId, true),
    );
  }

  function cant() {
    if (pending) return;
    setChoosing(false);
    if (answer === "cant") return;
    const before = { days, bringing };
    setDays(days.filter((day) => day !== chosenDate));
    setBringing(false);
    setSaidCant(true);
    run(
      () => {
        setDays(before.days);
        setBringing(before.bringing);
        setSaidCant(false);
      },
      () => setGoing(secret, data.outingId, false),
    );
  }

  function togglePlus() {
    if (pending || answer !== "going") return;
    const next = !bringing;
    setBringing(next);
    run(
      () => setBringing(!next),
      () => setPlusOne(secret, data.outingId, next),
    );
  }

  function confirmBooking() {
    if (pending || !booking) return;
    const chosen = booking;
    setLocalBooking({ by: viewerName, time: chosen.time, size: chosen.size });
    setBooking(null);
    setShare({ open: true, justBooked: true });
    run(
      () => {
        setLocalBooking(null);
        setShare({ open: false, justBooked: false });
      },
      () => markBooked(secret, data.outingId, { time: chosen.time, size: chosen.size }),
    );
  }

  const tag = ticketTag({ today, chosenDate, closeDay: data.closeDay });
  const tonight = tag === "Tonight";
  const soon = tonight ? null : inDaysLabel(today, chosenDate);
  const pick = party
    ? null
    : data.pickedByMe
      ? "your pick"
      : data.pickedBy
        ? `${data.pickedBy}’s pick`
        : null;
  const where = [party ? null : data.area, pick].filter(Boolean).join(" · ");

  const going = seats.filter((s) => s.answer === "going");
  const silent = seats.filter((s) => s.answer === "unanswered");
  const out = seats.filter((s) => s.answer === "cant");
  const showChoices = choosing || answer === "unanswered";

  return (
    <div className={styles.ticket}>
      {tag ? <span className={styles.tag}>{tag}</span> : null}
      <div className={styles.ticketTop}>
        <div className={styles.meta}>
          {tonight ? <b>Tonight</b> : <span>{shortDate(chosenDate)}</span>}
          {booked?.time ? <span>{formatTime(booked.time)}</span> : null}
          {party ? null : <span>{formatPriceTier(data.tier)}</span>}
          {soon ? <span>{soon}</span> : null}
        </div>
        <p className={styles.place}>{party ? "Dinner party" : data.place}</p>
        {where ? <p className={styles.area}>{where}</p> : null}
      </div>

      <div className={styles.tear} />

      <div className={styles.ticketBody}>
        {party ? null : booked ? (
          <>
            <div>
              <b>Booked</b> · table for {booked.size ?? heads}
              {booked.size !== null && booked.size !== heads ? `, now ${heads}` : ""} · by{" "}
              {booked.by}
            </div>
            <div>
              <button
                type="button"
                className={styles.tlink}
                aria-haspopup="dialog"
                onClick={() => setShare({ open: true, justBooked: false })}
              >
                Add to calendar or send to the group
              </button>
            </div>
          </>
        ) : booking ? (
          <BookingForm
            value={booking}
            onChange={setBooking}
            onConfirm={confirmBooking}
            onCancel={() => setBooking(null)}
            pending={pending}
          />
        ) : (
          <div className={styles.row}>
            <span className={styles.pending}>Not booked yet</span>
            <span className={styles.sepDot} aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              className={styles.tlink}
              onClick={() =>
                setBooking({ time: DEFAULT_TABLE_TIME, size: Math.max(1, heads) })
              }
            >
              I’ll book it
            </button>
          </div>
        )}

        <div>
          <span className={styles.label}>Going</span>
          {going.length
            ? going.map((s) => (s.plusOne ? `${s.name} +1` : s.name)).join(", ")
            : "Nobody yet"}
        </div>
        {silent.length ? (
          <div>
            <span className={styles.label}>Not said</span>
            {silent.map((s) => s.name).join(", ")}
          </div>
        ) : null}
        {out.length ? (
          <div>
            <span className={styles.label}>Can’t come</span>
            {out.map((s) => s.name).join(", ")}
          </div>
        ) : null}

        {showChoices ? (
          <div className={styles.two}>
            <button
              type="button"
              className={`${styles.btn} ${styles.amber}`}
              aria-pressed={answer === "going"}
              disabled={pending}
              onClick={go}
            >
              I’m in
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.line}`}
              aria-pressed={answer === "cant"}
              disabled={pending}
              onClick={cant}
            >
              Can’t make it
            </button>
          </div>
        ) : answer === "going" ? (
          <div className={styles.row}>
            <button type="button" className={styles.tlink} disabled={pending} onClick={togglePlus}>
              {plusOne ? "Remove my +1" : "Bring a +1"}
            </button>
            <span className={styles.sepDot} aria-hidden="true">
              ·
            </span>
            <button type="button" className={styles.tquiet} onClick={() => setChoosing(true)}>
              Change
            </button>
          </div>
        ) : (
          <div className={styles.row}>
            <button type="button" className={styles.tlink} onClick={() => setChoosing(true)}>
              Change
            </button>
          </div>
        )}

        {error ? (
          <p className={styles.pending} role="alert">
            {error}
          </p>
        ) : null}
      </div>

      {!party && booked ? (
        <ShareSheet
          open={share.open}
          onClose={closeShare}
          justBooked={share.justBooked}
          secret={secret}
          outingId={data.outingId}
          dinner={{
            place: data.place ?? "Dinner",
            area: data.area,
            chosenDate,
            time: booked.time,
            size: booked.size ?? heads,
          }}
        />
      ) : null}
    </div>
  );
}

function BookingForm({
  value,
  onChange,
  onConfirm,
  onCancel,
  pending,
}: {
  value: { time: string; size: number };
  onChange: (next: { time: string; size: number }) => void;
  onConfirm: () => void;
  onCancel: () => void;
  pending: boolean;
}) {
  const labelId = useId();
  return (
    <>
      <span className={styles.label} id={labelId}>
        Booked for
      </span>
      <div className={styles.times} role="group" aria-labelledby={labelId}>
        {TABLE_TIMES.map((time) => (
          <button
            key={time}
            type="button"
            aria-pressed={value.time === time}
            aria-label={formatTime(time)}
            onClick={() => onChange({ ...value, time })}
          >
            {shortTime(time)}
          </button>
        ))}
      </div>
      <span className={styles.label}>Table for</span>
      <div className={styles.stepper}>
        <button
          type="button"
          aria-label="Fewer"
          disabled={value.size <= 1}
          onClick={() => onChange({ ...value, size: Math.max(1, value.size - 1) })}
        >
          −
        </button>
        <output aria-live="polite">{value.size}</output>
        <button
          type="button"
          aria-label="More"
          disabled={value.size >= 40}
          onClick={() => onChange({ ...value, size: Math.min(40, value.size + 1) })}
        >
          +
        </button>
      </div>
      <div className={styles.two}>
        <button
          type="button"
          className={`${styles.btn} ${styles.dark}`}
          disabled={pending}
          onClick={onConfirm}
        >
          Booked
        </button>
        <button type="button" className={`${styles.btn} ${styles.line}`} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </>
  );
}
