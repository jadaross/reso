"use client";

import { TopBar } from "./timeline/top-bar";
import styles from "./shell.module.css";

/**
 * The persistent chrome: the top bar and the page under it.
 *
 * The page scrolls on the window now. There is no tab bar left to strand mid-
 * screen when iOS Safari collapses its toolbar, and a window scroll is what lets
 * the timeline open on today and the Today chip find its way back.
 */
export function Frame({
  base,
  secret,
  name,
  isAdmin,
  children,
}: {
  /** The Group Link path, `/g/<secret>`. */
  base: string;
  secret: string;
  name: string;
  isAdmin: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.shell}>
      <TopBar base={base} secret={secret} name={name} isAdmin={isAdmin} />
      <main className={styles.main}>{children}</main>
    </div>
  );
}
