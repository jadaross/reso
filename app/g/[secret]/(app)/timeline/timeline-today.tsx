"use client";

import { useEffect } from "react";

import styles from "./timeline.module.css";

export const TODAY_ID = "today";

/** Where the today line sits after a jump: about a quarter of the way down. */
const TODAY_AT = 0.25;

function reducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** Scroll the window so the today line sits a quarter of the way down. */
export function scrollToToday(smooth: boolean): void {
  const line = document.getElementById(TODAY_ID);
  if (!line) return;
  const top = line.getBoundingClientRect().top + window.scrollY - window.innerHeight * TODAY_AT;
  window.scrollTo({
    top: Math.max(0, top),
    behavior: smooth && !reducedMotion() ? "smooth" : "auto",
  });
}

/**
 * The amber "Today · Tue 3 Nov" line. The page opens on it: past above, the
 * month you can still do something about just below.
 */
export function TodayLine({ label }: { label: string }) {
  useEffect(() => {
    // After the frame, so the router's own scroll handling has already run.
    const frame = window.requestAnimationFrame(() => scrollToToday(false));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  return (
    <div id={TODAY_ID} className={styles.today} role="separator" aria-label={`Today, ${label}`}>
      <span>Today · {label}</span>
    </div>
  );
}
