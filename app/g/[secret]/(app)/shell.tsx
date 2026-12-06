import type { Member } from "@/lib/db/schema";

import { Frame } from "./frame";
import styles from "./shell.module.css";

/**
 * The frame every signed-in screen sits inside. Rendered once, by the layout.
 *
 * The Member's own name stays in the top bar on every screen: names are not
 * exclusive (ticket 04) and a wrong tap is corrected by noticing it, so seeing
 * "Sienna" up there is the defence. Its menu holds "Not you?", and Admin for
 * Admins only.
 */
export function Shell({
  secret,
  member,
  children,
}: {
  secret: string;
  member: Member;
  children: React.ReactNode;
}) {
  return (
    <Frame base={`/g/${secret}`} secret={secret} name={member.name} isAdmin={member.isAdmin}>
      {children}
    </Frame>
  );
}

/**
 * The frame for screens shown before anyone has claimed a name: no bar, because
 * there is nowhere to go until the app knows who you are.
 */
export function BareShell({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.shell}>
      <main className={`${styles.main} ${styles.bare}`}>{children}</main>
    </div>
  );
}
