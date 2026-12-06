import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { reminderSettings } from "@/lib/db/schema";

import {
  reminderFor,
  type MessageKind,
  type ReminderSetting,
  type ReminderSettings,
} from "./reminders";

/** Every row the Admin has touched, by kind. No row means the default. */
export async function loadReminderSettings(): Promise<ReminderSettings> {
  const rows = await getDb()
    .select({
      kind: reminderSettings.kind,
      enabled: reminderSettings.enabled,
      title: reminderSettings.title,
      body: reminderSettings.body,
    })
    .from(reminderSettings);
  return new Map(rows.map(({ kind, ...setting }) => [kind, setting]));
}

export async function loadReminderSetting(
  kind: MessageKind,
): Promise<ReminderSetting | undefined> {
  const [row] = await getDb()
    .select({
      enabled: reminderSettings.enabled,
      title: reminderSettings.title,
      body: reminderSettings.body,
    })
    .from(reminderSettings)
    .where(eq(reminderSettings.kind, kind))
    .limit(1);
  return row;
}

/**
 * Write one kind's switch and wording. Title or message left as null means the
 * built-in wording for that half. The switch is always written, so a row exists
 * once the Admin has touched a kind at all.
 */
export async function saveReminderSetting(
  kind: MessageKind,
  change: { enabled?: boolean; title?: string | null; body?: string | null },
): Promise<ReminderSetting> {
  const current = await loadReminderSetting(kind);
  const next: ReminderSetting = {
    enabled: change.enabled ?? current?.enabled ?? reminderFor(kind).defaultOn,
    title: change.title !== undefined ? change.title : (current?.title ?? null),
    body: change.body !== undefined ? change.body : (current?.body ?? null),
  };

  await getDb()
    .insert(reminderSettings)
    .values({ kind, ...next, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: reminderSettings.kind,
      set: { ...next, updatedAt: new Date() },
    });

  return next;
}
