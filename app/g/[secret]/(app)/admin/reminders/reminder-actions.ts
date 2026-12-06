"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { loadReminderSetting, saveReminderSetting } from "@/lib/cycle/reminder-settings";
import {
  isMessageKind,
  reminderFor,
  wordingFor,
  type MessageKind,
} from "@/lib/cycle/reminders";
import { getDb } from "@/lib/db";
import { pushSubscriptions } from "@/lib/db/schema";
import { requireAdmin } from "@/lib/identity/guard";
import { sendToSubscriptions } from "@/lib/push/send";

import { factsForKind, loadPreviewFacts } from "./facts";

export type ReminderResult =
  | { ok: true; note?: string; title?: string | null; body?: string | null }
  | { ok: false; error: string };

const TITLE_MAX = 80;
const BODY_MAX = 200;

function refresh(secret: string) {
  revalidatePath(`/g/${secret}/admin`);
  revalidatePath(`/g/${secret}/admin/reminders`);
}

/**
 * The Admin's text as it will be stored: trimmed, single-spaced, and null when
 * it is empty or the same as the built-in starting text, so an untouched half
 * keeps the built-in wording rather than a frozen copy of it.
 */
function normalise(
  raw: unknown,
  template: string,
  max: number,
  what: string,
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (typeof raw !== "string") return { ok: false, error: `That ${what} isn't text.` };
  const text = raw.trim().replace(/\s+/g, " ");
  if (text.length > max) {
    return { ok: false, error: `Keep the ${what} under ${max} characters.` };
  }
  return { ok: true, value: text === "" || text === template ? null : text };
}

function kindOf(raw: unknown): MessageKind | null {
  return typeof raw === "string" && isMessageKind(raw) ? raw : null;
}

/** Turn one reminder on or off. */
export async function setReminderOn(
  secret: string,
  rawKind: string,
  enabled: boolean,
): Promise<ReminderResult> {
  await requireAdmin();
  const kind = kindOf(rawKind);
  if (!kind || typeof enabled !== "boolean") return { ok: false, error: "No such reminder." };

  await saveReminderSetting(kind, { enabled });
  refresh(secret);
  return { ok: true, note: enabled ? "On." : "Off." };
}

/** Save one reminder's title and message. Empty puts the built-in wording back. */
export async function saveReminderWording(
  secret: string,
  rawKind: string,
  rawTitle: string,
  rawBody: string,
): Promise<ReminderResult> {
  await requireAdmin();
  const kind = kindOf(rawKind);
  if (!kind) return { ok: false, error: "No such reminder." };

  const { template } = reminderFor(kind);
  const title = normalise(rawTitle, template.title, TITLE_MAX, "title");
  if (!title.ok) return title;
  const body = normalise(rawBody, template.body, BODY_MAX, "message");
  if (!body.ok) return body;

  const saved = await saveReminderSetting(kind, { title: title.value, body: body.value });
  refresh(secret);
  return { ok: true, note: "Saved.", title: saved.title, body: saved.body };
}

/**
 * Send this reminder, as it would go out now, to the Admin's own phones only —
 * with whatever is in the boxes, saved or not.
 */
export async function sendReminderTest(
  secret: string,
  rawKind: string,
  rawTitle: string,
  rawBody: string,
): Promise<ReminderResult> {
  const admin = await requireAdmin();
  const kind = kindOf(rawKind);
  if (!kind) return { ok: false, error: "No such reminder." };

  const { template, tag } = reminderFor(kind);
  const title = normalise(rawTitle, template.title, TITLE_MAX, "title");
  if (!title.ok) return title;
  const body = normalise(rawBody, template.body, BODY_MAX, "message");
  if (!body.ok) return body;

  const devices = await getDb()
    .select({
      id: pushSubscriptions.id,
      endpoint: pushSubscriptions.endpoint,
      p256dh: pushSubscriptions.p256dh,
      auth: pushSubscriptions.auth,
    })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.memberId, admin.id));

  if (devices.length === 0) {
    return {
      ok: false,
      error:
        "You have no phone with notifications on. Open Reso from the Home Screen and allow them.",
    };
  }

  const current = await loadReminderSetting(kind);
  const facts = factsForKind(kind, await loadPreviewFacts());
  const copy = wordingFor(kind, facts, {
    enabled: current?.enabled ?? true,
    title: title.value,
    body: body.value,
  });

  const { sent, removed } = await sendToSubscriptions(devices, {
    ...copy,
    url: `/g/${secret}`,
    tag: `test-${tag}`,
  });

  if (sent === 0) {
    return {
      ok: false,
      error:
        removed > 0
          ? "Your phone's subscription had expired, so it has been cleared. Turn notifications on again."
          : "It didn't go through. Nothing was delivered.",
    };
  }
  return { ok: true, note: `Sent to your ${sent === 1 ? "phone" : `${sent} phones`}.` };
}
