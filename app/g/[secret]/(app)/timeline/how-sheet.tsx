"use client";

import { Sheet } from "./sheet";
import styles from "./timeline.module.css";

/** The whole of Reso in four lines. */
export function HowSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="How it works">
      <ol className={styles.how}>
        <li>Tap the nights you&rsquo;re free.</li>
        <li>Add places to the draw.</li>
        <li>On the 22nd, Reso picks a place and the night most of you can do.</li>
        <li>Go. Then rate it.</li>
      </ol>
      <button
        type="button"
        className={`${styles.btn} ${styles.line} ${styles.sheetDone}`}
        onClick={onClose}
      >
        Got it
      </button>
    </Sheet>
  );
}
