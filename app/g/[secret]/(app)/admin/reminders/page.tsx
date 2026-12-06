import Link from "next/link";
import { redirect } from "next/navigation";

import { loadReminderSettings } from "@/lib/cycle/reminder-settings";
import {
  REMINDERS,
  copyFor,
  isEnabled,
  placeholderValues,
} from "@/lib/cycle/reminders";
import { currentMember } from "@/lib/identity/guard";

import styles from "../../page.module.css";
import admin from "../admin.module.css";
import { factsForKind, loadPreviewFacts } from "./facts";
import { ReminderList, type ReminderRow } from "./reminder-list";

export default async function RemindersPage({
  params,
}: {
  params: Promise<{ secret: string }>;
}) {
  const { secret } = await params;
  const member = await currentMember();
  if (!member) redirect(`/g/${secret}`);

  if (!member.isAdmin) {
    return (
      <>
        <h1 className={styles.title}>Not for you</h1>
        <p className={styles.lede}>Only the Admin can change the reminders.</p>
      </>
    );
  }

  const [settings, facts] = await Promise.all([loadReminderSettings(), loadPreviewFacts()]);

  const rows: ReminderRow[] = REMINDERS.map((reminder) => {
    const forKind = factsForKind(reminder.kind, facts);
    const setting = settings.get(reminder.kind);
    return {
      kind: reminder.kind,
      group: reminder.group,
      when: reminder.when,
      who: reminder.who,
      tapped: Boolean(reminder.tapped),
      enabled: isEnabled(reminder.kind, settings),
      template: reminder.template,
      title: setting?.title ?? null,
      body: setting?.body ?? null,
      builtIn: copyFor(reminder.kind, forKind),
      values: placeholderValues(reminder.kind, forKind),
    };
  });

  return (
    <>
      <Link href={`/g/${secret}/admin`} className={admin.back}>
        &lsaquo; Admin
      </Link>
      <h1 className={styles.title}>Reminders</h1>
      <ReminderList secret={secret} rows={rows} />
      <p className={admin.hint}>Timed ones go out at 9am.</p>
    </>
  );
}
