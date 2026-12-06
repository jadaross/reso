/**
 * The dinner as a calendar file, so "Apple Calendar" on the ticket can put it in
 * someone's phone and the phone does the reminding from then on.
 *
 * One VEVENT in Europe/London, three hours long. Times are written as London
 * wall-clock times with the zone attached, never converted to UTC by hand: the
 * calendar app knows when the clocks change, and we would only get it wrong.
 */
import type { DayString } from "./dates";

export type CalendarDinner = {
  outingId: string;
  month: string;
  chosenDate: DayString;
  /** "19:30". Without a booked time the evening is assumed to start at half seven. */
  time: string | null;
  /** The place's name, or "Dinner party". */
  summary: string;
  /** Place and area, where known. */
  location: string | null;
  description: string | null;
};

const DEFAULT_TIME = "19:30";
const LENGTH_HOURS = 3;

/** Europe/London's rules, so a calendar that does not know the zone still lands right. */
const LONDON = [
  "BEGIN:VTIMEZONE",
  "TZID:Europe/London",
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:+0000",
  "TZOFFSETTO:+0100",
  "TZNAME:BST",
  "DTSTART:19700329T010000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0000",
  "TZNAME:GMT",
  "DTSTART:19701025T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
];

/** RFC 5545 text: backslash, semicolon, comma and newlines escaped. */
export function escapeText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** Lines longer than 75 octets are folded onto continuation lines starting with a space. */
export function foldLine(line: string): string {
  const bytes = new TextEncoder();
  if (bytes.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  for (const char of line) {
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes.encode(current + char).length > limit) {
      parts.push(current);
      current = char;
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts.join("\r\n ");
}

/** "2027-01-16" and "19:30" → "20270116T193000", plus hours, rolling past midnight. */
export function localStamp(day: DayString, time: string, plusHours = 0): string {
  const [hours, minutes] = time.split(":").map(Number);
  const at = new Date(`${day}T00:00:00Z`);
  at.setUTCMinutes(hours * 60 + minutes + plusHours * 60);
  const iso = at.toISOString(); // 2027-01-16T19:30:00.000Z, read as wall-clock
  return `${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}T${iso.slice(11, 13)}${iso.slice(14, 16)}00`;
}

function utcStamp(now: Date): string {
  return now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function calendarFileName(month: string): string {
  return `reso-${month.slice(0, 7)}.ics`;
}

export function calendarFile(dinner: CalendarDinner, now: Date = new Date()): string {
  const time = dinner.time && /^([01]\d|2[0-3]):[0-5]\d$/.test(dinner.time) ? dinner.time : DEFAULT_TIME;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Reso//Dinner//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...LONDON,
    "BEGIN:VEVENT",
    `UID:${dinner.outingId}@reso`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART;TZID=Europe/London:${localStamp(dinner.chosenDate, time)}`,
    `DTEND;TZID=Europe/London:${localStamp(dinner.chosenDate, time, LENGTH_HOURS)}`,
    `SUMMARY:${escapeText(dinner.summary)}`,
    ...(dinner.location ? [`LOCATION:${escapeText(dinner.location)}`] : []),
    ...(dinner.description ? [`DESCRIPTION:${escapeText(dinner.description)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
