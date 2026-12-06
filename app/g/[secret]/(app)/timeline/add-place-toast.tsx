"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import styles from "./add-place.module.css";

const SHOWN_MS = 1800;

/** A one-line confirmation that fades on its own, above any sheet. */
export function useToast(): [React.ReactNode, (message: string) => void] {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((next: string) => {
    if (timer.current) clearTimeout(timer.current);
    setMessage(next);
    timer.current = setTimeout(() => setMessage(null), SHOWN_MS);
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const node = (
    <div className={styles.toastSlot} role="status" aria-live="polite">
      {message ? <div className={styles.toast}>{message}</div> : null}
    </div>
  );
  return [node, show];
}
