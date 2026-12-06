"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { addedLine, QuickAdd, type AddedPick } from "./add-place-quick";
import { useToast } from "./add-place-toast";
import styles from "./add-place.module.css";
import { Sheet } from "./sheet";

/** How long after the window stops scrolling the button grows back. */
const SETTLE_MS = 700;

/**
 * The floating "+ Add a place" button, bottom right, that shrinks to a round "+"
 * while the page scrolls, and the quick-add sheet it opens.
 *
 * It steps aside while any sheet is open. Every timeline sheet locks the page
 * by setting the body's overflow to hidden, so that is what it watches.
 */
export function AddPlaceButton(props: { secret: string }) {
  const [open, setOpen] = useState(false);
  const [mini, setMini] = useState(false);
  const [covered, setCovered] = useState(false);
  const [toast, showToast] = useToast();
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onScroll = () => {
      setMini(true);
      if (settle.current) clearTimeout(settle.current);
      settle.current = setTimeout(() => setMini(false), SETTLE_MS);
    };
    // Captured on the document so it hears the window scrolling and, should
    // the timeline ever sit in a scrolling box, that box too.
    const options = { capture: true, passive: true } as const;
    document.addEventListener("scroll", onScroll, options);
    return () => {
      document.removeEventListener("scroll", onScroll, options);
      if (settle.current) clearTimeout(settle.current);
    };
  }, []);

  useEffect(() => {
    const body = document.body;
    const check = () => setCovered(body.style.overflow === "hidden");
    check();
    const watcher = new MutationObserver(check);
    watcher.observe(body, { attributes: true, attributeFilter: ["style"] });
    return () => watcher.disconnect();
  }, []);

  const close = useCallback(() => setOpen(false), []);

  function onAdded(pick: AddedPick) {
    setOpen(false);
    showToast(addedLine(pick));
  }

  return (
    <>
      <button
        type="button"
        className={mini ? `${styles.fab} ${styles.mini}` : styles.fab}
        hidden={open || covered}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <span aria-hidden="true">+</span>
        <span className={styles.fabLabel}>Add a place</span>
      </button>

      <Sheet open={open} onClose={close} title="Add a place">
        <QuickAdd secret={props.secret} autoFocus onAdded={onAdded} />
      </Sheet>

      {toast}
    </>
  );
}
