# 42 — The Admin controls every reminder

**What's wrong:** Reminders were going to be a per-person settings screen. Jada wants one set,
controlled by her.

**What to build:** Admin › Reminders lists every kind below, grouped Before the draw / The draw /
The dinner / After. Each row: title, "when · who", an on/off switch. Tapping a row shows a
notification preview and lets the Admin edit the title and message and send a test to herself.
Stored in reminder_settings (migration 0006): no row means the default. Placeholders {month},
{next}, {place}, {date}, {time}, {tier}, {n}, {total}, {name} are filled in at send time; unknown
placeholders are left out. All timed kinds fire from the 9am daily cron (Hobby allows one).

| kind | when | who | default |
| --- | --- | --- | --- |
| opened | 1st | everyone | on |
| vote-open (new) | 1st | everyone | on |
| stock-up | 5th | everyone | on |
| nights-early (new) | 8th | not in yet | on |
| empty-draw (new) | 15th, only if the tier has no Picks | everyone | on |
| last-call | 15th | not in yet | on |
| closing-soon | 20th | not in yet (was everyone) | on |
| nights-lastday (new) | 21st | not in yet | on |
| last-one (new) | any day before close, when exactly one Member is not in | that Member | on |
| months-ahead (new) | 1st of Jan, Apr, Jul, Oct | everyone | off |
| vote-lastday (new) | last day of the month | hasn't voted | off |
| announced | Close Day | everyone | on |
| your-pick (new) | Close Day | whoever added the drawn place | on |
| book-nudge | 3 days after the draw, unbooked | picker, else Admins | on |
| host-needed (new) | 3 days after the draw, party months | everyone | on |
| booked | someone taps Booked | everyone | on |
| headcount | plans change after booking | the booker | on |
| week-before | a week before | going | on |
| day-before | the day before | going | on |
| dinner-day (new) | the day, 9am | going | on |
| rate | the morning after | went | on |
| rate-again (new) | 3 days after, unrated | went, unrated | off |
| verdict (new) | a week after | everyone | on |

The Admin's free-text "note to everyone" stays in Admin as it is.

**Status:** done (2026-12-06)
