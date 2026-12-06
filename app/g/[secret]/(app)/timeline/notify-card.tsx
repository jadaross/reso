"use client";

import { useEffect, useState } from "react";

import styles from "./timeline.module.css";

/**
 * One card under the today line for a Device with no push subscription.
 *
 * The same flow as components/device-setup.tsx: on an iPhone, push only works
 * from the Home Screen app, so Safari is asked to install first. Dismissed or
 * subscribed, it never comes back on this Device.
 */

const DONE = "reso-notify-card-done";

type State = "hidden" | "install" | "enable";

function remembered(): boolean {
  try {
    return window.localStorage.getItem(DONE) === "1";
  } catch {
    return false;
  }
}

function remember(): void {
  try {
    window.localStorage.setItem(DONE, "1");
  } catch {
    // Private browsing: the card still goes for this visit.
  }
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

function isAppleMobile(): boolean {
  const ua = window.navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

export function NotifyCard() {
  const [state, setState] = useState<State>("hidden");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (remembered()) return;
      if (isAppleMobile() && !isStandalone()) {
        if (!cancelled) setState("install");
        return;
      }
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        return;
      }
      if (Notification.permission === "denied") return;
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription) {
          remember();
          return;
        }
      } catch {
        // Fall through and offer it.
      }
      if (!cancelled) setState("enable");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function dismiss() {
    remember();
    setState("hidden");
  }

  async function turnOn() {
    setBusy(true);
    setError(null);
    try {
      // First thing after the tap: iOS ignores a permission request once
      // anything has been awaited, because the gesture has expired.
      let permission = Notification.permission;
      if (permission !== "granted") permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setError("Notifications are off for Reso in Settings.");
        return;
      }
      await navigator.serviceWorker.register("/sw.js");
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeVapidKey(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""),
      });
      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });
      if (!response.ok) {
        setError("Couldn’t turn notifications on.");
        return;
      }
      remember();
      setState("hidden");
    } catch {
      setError("Couldn’t turn notifications on.");
    } finally {
      setBusy(false);
    }
  }

  if (state === "hidden") return null;

  return (
    <div className={styles.notify}>
      <span className={styles.notifyTitle}>Turn on notifications</span>
      {state === "install" ? (
        <p>First add Reso to your Home Screen: tap Share, then Add to Home Screen. Open it from there.</p>
      ) : null}
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <div className={styles.notifyActions}>
        {state === "enable" ? (
          <button
            type="button"
            className={`${styles.btn} ${styles.amber}`}
            disabled={busy}
            onClick={turnOn}
          >
            Turn on
          </button>
        ) : null}
        <button type="button" className={`${styles.btn} ${styles.line}`} onClick={dismiss}>
          Not now
        </button>
      </div>
    </div>
  );
}

/** VAPID keys travel as base64url; PushManager wants raw bytes. */
function decodeVapidKey(key: string): Uint8Array<ArrayBuffer> {
  const padded = (key + "=".repeat((4 - (key.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
