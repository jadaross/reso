"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import { switchName } from "../actions";
import { HowSheet } from "./how-sheet";
import { scrollToToday, TODAY_ID } from "./timeline-today";
import styles from "./top-bar.module.css";

type Away = "up" | "down" | null;

/**
 * The bar over the timeline: a Today chip while the line is off screen, "?" for
 * how it works, and the name with its small menu. No brand, no tabs.
 */
export function TopBar({
  base,
  secret,
  name,
  isAdmin,
}: {
  /** `/g/<secret>` */
  base: string;
  secret: string;
  name: string;
  isAdmin: boolean;
}) {
  const bar = useRef<HTMLElement>(null);
  const pathname = usePathname();
  const [away, setAway] = useState<Away>(null);
  const [how, setHow] = useState(false);
  const closeHow = useCallback(() => setHow(false), []);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const line = document.getElementById(TODAY_ID);
      if (!line) {
        setAway(null);
        return;
      }
      const rect = line.getBoundingClientRect();
      const barBottom = bar.current?.getBoundingClientRect().bottom ?? 0;
      setAway(rect.bottom < barBottom ? "up" : rect.top > window.innerHeight ? "down" : null);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [pathname]);

  return (
    <header ref={bar} className={styles.bar}>
      {away ? (
        <button type="button" className={styles.now} onClick={() => scrollToToday(true)}>
          {away === "up" ? "↑ Today" : "↓ Today"}
        </button>
      ) : null}

      <button
        type="button"
        className={styles.q}
        aria-label="How it works"
        aria-haspopup="dialog"
        onClick={() => setHow(true)}
      >
        <span aria-hidden="true">?</span>
      </button>

      <NameMenu base={base} secret={secret} name={name} isAdmin={isAdmin} />

      <HowSheet open={how} onClose={closeHow} />
    </header>
  );
}

function NameMenu({
  base,
  secret,
  name,
  isAdmin,
}: {
  base: string;
  secret: string;
  name: string;
  isAdmin: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const wrap = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    first.current?.focus();
    const onDown = (event: PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function notYou() {
    startTransition(async () => {
      await switchName(secret);
      setOpen(false);
      router.push(base);
      router.refresh();
    });
  }

  return (
    <div ref={wrap} className={styles.menuWrap}>
      <button
        type="button"
        className={styles.me}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {name} <span className={styles.caret} aria-hidden="true">▾</span>
      </button>
      {open ? (
        <div className={styles.menu} role="menu">
          <button
            ref={first}
            type="button"
            role="menuitem"
            disabled={pending}
            onClick={notYou}
          >
            Not you?
          </button>
          <Link role="menuitem" href={`${base}/places`} onClick={() => setOpen(false)}>
            Your places
          </Link>
          {isAdmin ? (
            <Link role="menuitem" href={`${base}/admin`} onClick={() => setOpen(false)}>
              Admin
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
