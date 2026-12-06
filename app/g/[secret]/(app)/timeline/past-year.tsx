"use client";

import { useId, useState } from "react";

import styles from "./timeline.module.css";

/** An earlier year, folded to one row: "2025 · 11 dinners · Show". */
export function PastYearFold({
  year,
  count,
  children,
}: {
  year: number;
  count: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();

  return (
    <>
      <button
        type="button"
        className={styles.earlier}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((current) => !current)}
      >
        <span>
          <b>{year}</b> · {count === 1 ? "1 dinner" : `${count} dinners`}
        </span>
        <span>{open ? "Hide" : "Show"}</span>
      </button>
      <div id={id} className={styles.fold} hidden={!open}>
        {children}
      </div>
    </>
  );
}
