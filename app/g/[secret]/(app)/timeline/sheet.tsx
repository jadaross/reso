"use client";

import { useEffect, useRef } from "react";

import styles from "./sheet.module.css";

/**
 * A bottom sheet over the timeline: a scrim, a grabber and a scoped task.
 *
 * Shared by every sheet on the timeline (the draw, quick add, how it works,
 * booked-and-share) so they all open, close and scroll the same way. Escape and
 * a tap on the scrim close it; the page behind keeps its scroll position.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      <div className={styles.scrim} onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className={styles.grab} />
        {title ? <h2 className={styles.title}>{title}</h2> : null}
        {children}
      </div>
    </>
  );
}
