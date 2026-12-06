"use client";

import { Sheet } from "./sheet";
import styles from "./how-sheet.module.css";

/**
 * Reso in four steps, each beside a small copy of the thing you will meet on
 * the timeline, so a friend who has never opened it can match the words to the
 * screen.
 */
export function HowSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="How Reso works">
      <p className={styles.lede}>One dinner a month, picked for you.</p>
      <ol className={styles.steps}>
        <li className={styles.step}>
          <span className={styles.n}>1</span>
          <div className={styles.text}>
            <b>Tap the nights you&rsquo;re free</b>
            <span>Scroll to any month and tap the days you can do. Change them whenever.</span>
          </div>
          <div className={styles.pic} aria-hidden="true">
            <span className={styles.day}>11</span>
            <span className={`${styles.day} ${styles.on}`}>
              12
              <i />
            </span>
            <span className={styles.day}>13</span>
          </div>
        </li>
        <li className={styles.step}>
          <span className={styles.n}>2</span>
          <div className={styles.text}>
            <b>Add places you want to try</b>
            <span>Tap Add a place and pick a price. Nobody sees it unless it&rsquo;s drawn.</span>
          </div>
          <div className={styles.pic} aria-hidden="true">
            <span className={styles.pill}>+ Add a place</span>
          </div>
        </li>
        <li className={styles.step}>
          <span className={styles.n}>3</span>
          <div className={styles.text}>
            <b>Reso picks on the 22nd</b>
            <span>
              It takes the night most of you can do, then draws one place at that
              month&rsquo;s price.
            </span>
          </div>
          <div className={styles.pic} aria-hidden="true">
            <span className={styles.ticket}>
              <small>Sat 12 Dec</small>
              Kiln
            </span>
          </div>
        </li>
        <li className={styles.step}>
          <span className={styles.n}>4</span>
          <div className={styles.text}>
            <b>Go, then rate it</b>
            <span>Someone books the table. The day after, give it stars.</span>
          </div>
          <div className={styles.pic} aria-hidden="true">
            <span className={styles.stars}>★★★★☆</span>
          </div>
        </li>
      </ol>
      <p className={styles.foot}>Each month is £, ££ or £££. You vote on it two months ahead.</p>
      <button type="button" className={styles.done} onClick={onClose}>
        Got it
      </button>
    </Sheet>
  );
}
