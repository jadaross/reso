"use client";

import { Fragment, useState, useTransition } from "react";

import {
  REMINDER_GROUPS,
  fillPlaceholders,
  type MessageKind,
  type ReminderGroup,
} from "@/lib/cycle/reminders";

import styles from "./reminders.module.css";
import {
  saveReminderWording,
  sendReminderTest,
  setReminderOn,
  type ReminderResult,
} from "./reminder-actions";

export type ReminderRow = {
  kind: MessageKind;
  group: ReminderGroup;
  when: string;
  who: string;
  tapped: boolean;
  enabled: boolean;
  template: { title: string; body: string };
  /** The Admin's own wording, where she has written some. */
  title: string | null;
  body: string | null;
  /** What goes out when she has not, for the month the preview describes. */
  builtIn: { title: string; body: string };
  values: Record<string, string>;
};

const TITLE_MAX = 80;
const BODY_MAX = 200;

/** One half of the notification as it would arrive, given what is in the box. */
function shown(field: string, saved: string | null, template: string, builtIn: string): string {
  const text = field.trim();
  if (text === "" || (saved === null && text === template)) return builtIn;
  return text;
}

export function ReminderList({ secret, rows }: { secret: string; rows: ReminderRow[] }) {
  const [state, setState] = useState(() =>
    Object.fromEntries(
      rows.map((row) => [
        row.kind,
        {
          enabled: row.enabled,
          savedTitle: row.title,
          savedBody: row.body,
          title: row.title ?? row.template.title,
          body: row.body ?? row.template.body,
        },
      ]),
    ) as Record<
      MessageKind,
      {
        enabled: boolean;
        savedTitle: string | null;
        savedBody: string | null;
        title: string;
        body: string;
      }
    >,
  );
  const [open, setOpen] = useState<MessageKind | null>(null);
  const [message, setMessage] = useState<{ kind: MessageKind; text: string; ok: boolean } | null>(
    null,
  );
  const [pending, startTransition] = useTransition();

  function update(kind: MessageKind, change: Partial<(typeof state)[MessageKind]>) {
    setState((current) => ({ ...current, [kind]: { ...current[kind], ...change } }));
  }

  function run(kind: MessageKind, action: () => Promise<ReminderResult>, after?: (r: ReminderResult) => void) {
    startTransition(async () => {
      const result = await action();
      setMessage({
        kind,
        ok: result.ok,
        text: result.ok ? (result.note ?? "Done.") : result.error,
      });
      after?.(result);
    });
  }

  function toggle(kind: MessageKind) {
    const enabled = !state[kind].enabled;
    update(kind, { enabled });
    run(kind, () => setReminderOn(secret, kind, enabled), (result) => {
      if (!result.ok) update(kind, { enabled: !enabled });
      else setMessage(null);
    });
  }

  return (
    <div>
      {REMINDER_GROUPS.map((group) => (
        <Fragment key={group}>
          <h2 className={styles.group}>{group}</h2>
          <ul className={styles.list}>
            {rows
              .filter((row) => row.group === group)
              .map((row) => {
                const mine = state[row.kind];
                const isOpen = open === row.kind;
                const title = shown(
                  mine.title,
                  mine.savedTitle,
                  row.template.title,
                  row.builtIn.title,
                );
                const body = shown(mine.body, mine.savedBody, row.template.body, row.builtIn.body);
                const previewTitle =
                  title === row.builtIn.title ? title : fillPlaceholders(title, row.values);
                const previewBody =
                  body === row.builtIn.body ? body : fillPlaceholders(body, row.values);
                const headTitle = mine.savedTitle
                  ? fillPlaceholders(mine.savedTitle, row.values) || row.builtIn.title
                  : row.builtIn.title;

                return (
                  <li key={row.kind} className={mine.enabled ? styles.row : `${styles.row} ${styles.off}`}>
                    <div className={styles.head}>
                      <button
                        type="button"
                        className={styles.open}
                        aria-expanded={isOpen}
                        onClick={() => {
                          setOpen(isOpen ? null : row.kind);
                          setMessage(null);
                        }}
                      >
                        <span className={styles.title}>{headTitle}</span>
                        <span className={styles.when}>
                          {row.when} &middot; {row.who}
                        </span>
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={mine.enabled}
                        aria-label={`${headTitle}: ${mine.enabled ? "on" : "off"}`}
                        className={styles.switch}
                        disabled={pending}
                        onClick={() => toggle(row.kind)}
                      />
                    </div>

                    {isOpen ? (
                      <div className={styles.edit}>
                        <div className={styles.notif} aria-label="Preview">
                          <div className={styles.app}>
                            <span>RESO</span>
                            <span>{row.tapped ? "now" : "9:00"}</span>
                          </div>
                          <b>{previewTitle}</b>
                          {previewBody}
                        </div>
                        <label className={styles.label}>
                          Title
                          <input
                            className={styles.field}
                            value={mine.title}
                            maxLength={TITLE_MAX}
                            onChange={(event) => update(row.kind, { title: event.target.value })}
                          />
                        </label>
                        <label className={styles.label}>
                          Message
                          <textarea
                            className={styles.field}
                            value={mine.body}
                            maxLength={BODY_MAX}
                            rows={2}
                            onChange={(event) => update(row.kind, { body: event.target.value })}
                          />
                        </label>
                        <p className={styles.keys}>
                          {"{month} {next} {place} {date} {time} {tier} {n} {total} {name}"}
                        </p>
                        <div className={styles.buttons}>
                          <button
                            type="button"
                            className={styles.save}
                            disabled={pending}
                            onClick={() =>
                              run(
                                row.kind,
                                () => saveReminderWording(secret, row.kind, mine.title, mine.body),
                                (result) => {
                                  if (!result.ok) return;
                                  const savedTitle = result.title ?? null;
                                  const savedBody = result.body ?? null;
                                  update(row.kind, {
                                    savedTitle,
                                    savedBody,
                                    title: savedTitle ?? row.template.title,
                                    body: savedBody ?? row.template.body,
                                  });
                                },
                              )
                            }
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            className={styles.test}
                            disabled={pending}
                            onClick={() =>
                              run(row.kind, () =>
                                sendReminderTest(secret, row.kind, mine.title, mine.body),
                              )
                            }
                          >
                            Send me a test
                          </button>
                        </div>
                        {message && message.kind === row.kind ? (
                          <p
                            className={message.ok ? styles.note : styles.error}
                            role="status"
                          >
                            {message.text}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
          </ul>
        </Fragment>
      ))}
    </div>
  );
}
