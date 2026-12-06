"use client";

import { useEffect, useRef, useState } from "react";

import { shortDate } from "@/lib/cycle/announcement";
import {
  bookedMessage,
  googleCalendarUrl,
  whatsAppUrl,
  type BookedDinner,
} from "@/lib/cycle/timeline";

import { Sheet } from "./sheet";
import styles from "./timeline.module.css";

/**
 * "Booked. Tell everyone?" — the calendar and the group chat, one tap each.
 * Nothing reaches WhatsApp without a human tap; Reso only writes the message.
 */
export function ShareSheet({
  open,
  onClose,
  justBooked,
  secret,
  outingId,
  dinner,
}: {
  open: boolean;
  onClose: () => void;
  justBooked: boolean;
  secret: string;
  outingId: string;
  dinner: BookedDinner;
}) {
  const message = bookedMessage(dinner);
  const [status, setStatus] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  function say(text: string) {
    setStatus(text);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus(null), 2000);
  }

  async function copy() {
    if (await copyText(message)) say("Copied");
    else say("Couldn’t copy here");
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={justBooked ? "Booked. Tell everyone?" : `${dinner.place} · ${shortDate(dinner.chosenDate)}`}
    >
      <p className={styles.sheetLead}>{message}</p>
      <div className={styles.shares}>
        <a href={`/g/${secret}/calendar/${outingId}`}>Apple Calendar</a>
        <a href={googleCalendarUrl(dinner)} target="_blank" rel="noopener noreferrer">
          Google Calendar
        </a>
        <a href={whatsAppUrl(message)} target="_blank" rel="noopener noreferrer">
          Send on WhatsApp
        </a>
        <button type="button" onClick={copy}>
          Copy message
        </button>
      </div>
      <p className={styles.status} role="status">
        {status}
      </p>
      <button type="button" className={`${styles.btn} ${styles.line}`} onClick={onClose}>
        Done
      </button>
    </Sheet>
  );
}

/** The clipboard where there is one, a hidden field and execCommand where not. */
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the older way.
  }
  try {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    const ok = document.execCommand("copy");
    field.remove();
    return ok;
  } catch {
    return false;
  }
}
