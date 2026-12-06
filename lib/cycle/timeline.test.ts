import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  bookedMessage,
  buildTimeline,
  daysBetween,
  formatTime,
  googleCalendarUrl,
  inDaysLabel,
  RATE_STAYS_MS,
  shortTime,
  ticketTag,
  topThree,
  type TimelineOuting,
} from "./timeline";

const NOW = Date.UTC(2026, 10, 3, 12);

function outing(
  month: string,
  status: TimelineOuting["status"],
  chosenDate: string | null = `${month.slice(0, 7)}-14`,
): TimelineOuting {
  return { id: month, month, status, kind: "restaurant", chosenDate };
}

const none = { attended: new Set<string>(), ratedAt: new Map<string, number>() };

describe("the timeline around today", () => {
  // Tue 3 Nov: November is settled, December is open for nights.
  const outings = [
    outing("2025-11-01", "done"),
    outing("2025-12-01", "done"),
    outing("2026-09-01", "done"),
    outing("2026-10-01", "done"),
    outing("2026-11-01", "announced"),
    outing("2026-12-01", "open", null),
  ];

  it("puts this month's ticket first under the line, then the open month, then a year of months", () => {
    const t = buildTimeline({ today: "2026-11-03", now: NOW, outings, viewer: none });
    const [first, second, third] = t.ahead;
    assert.deepEqual(first, { type: "ticket", outing: outings[4] });
    assert.equal(second.type, "nights");
    assert.ok(second.type === "nights" && second.open && second.month === "2026-12-01");
    assert.ok(third.type === "year" && third.year === 2027);

    const months = t.ahead.flatMap((e) => (e.type === "nights" ? [e.month] : []));
    assert.equal(months[0], "2026-12-01");
    assert.equal(months.at(-1), "2027-11-01");
    assert.equal(months.length, 12);
  });

  it("carries the vote on the month after next only", () => {
    const t = buildTimeline({ today: "2026-11-03", now: NOW, outings, viewer: none });
    const votes = t.ahead.filter((e) => e.type === "nights" && e.vote);
    assert.equal(votes.length, 1);
    assert.ok(votes[0].type === "nights" && votes[0].month === "2027-01-01");
  });

  it("shows this year in full and folds earlier years", () => {
    const t = buildTimeline({ today: "2026-11-03", now: NOW, outings, viewer: none });
    assert.deepEqual(
      t.earlier.map((y) => [y.year, y.count]),
      [[2025, 2]],
    );
    assert.deepEqual(
      t.shown.map((y) => [y.year, y.outings.map((o) => o.month)]),
      [[2026, ["2026-09-01", "2026-10-01"]]],
    );
  });

  it("keeps last year open in a year with no dinner yet", () => {
    const t = buildTimeline({ today: "2027-01-03", now: NOW, outings, viewer: none });
    assert.deepEqual(t.earlier.map((y) => y.year), [2025]);
    assert.deepEqual(t.shown.map((y) => y.year), [2026]);
  });

  it("pulls an unrated dinner the viewer went to down to just above the line", () => {
    const viewer = { attended: new Set(["2026-09-01", "2026-10-01"]), ratedAt: new Map([["2026-09-01", 0]]) };
    const t = buildTimeline({ today: "2026-11-03", now: NOW, outings, viewer });
    assert.deepEqual(t.rate.map((o) => o.month), ["2026-10-01"]);
    assert.deepEqual(t.shown[0].outings.map((o) => o.month), ["2026-09-01"]);
    assert.equal(t.shown[0].count, 2);
  });

  it("leaves a just-rated card where it is for a while", () => {
    const viewer = { attended: new Set(["2026-10-01"]), ratedAt: new Map([["2026-10-01", NOW - 1000]]) };
    const t = buildTimeline({ today: "2026-11-03", now: NOW, outings, viewer });
    assert.equal(t.rate.length, 1);
    const later = buildTimeline({ today: "2026-11-03", now: NOW + RATE_STAYS_MS, outings, viewer });
    assert.equal(later.rate.length, 0);
  });

  it("after this month's dinner, starts under the line with next month's ticket once drawn", () => {
    const after = [
      outing("2026-11-01", "done"),
      outing("2026-12-01", "announced", "2026-12-12"),
    ];
    const t = buildTimeline({ today: "2026-11-22", now: NOW, outings: after, viewer: none });
    assert.equal(t.ahead[0].type, "ticket");
    assert.ok(t.ahead[0].type === "ticket" && t.ahead[0].outing.month === "2026-12-01");
    assert.deepEqual(t.shown[0].outings.map((o) => o.month), ["2026-11-01"]);
  });

  it("skips a finished month nobody had a night for", () => {
    const t = buildTimeline({
      today: "2026-11-03",
      now: NOW,
      outings: [outing("2026-10-01", "done", null)],
      viewer: none,
    });
    assert.equal(t.shown.length, 0);
  });

  it("keeps a settled month the cron has not finished yet under the line", () => {
    const t = buildTimeline({
      today: "2026-12-02",
      now: NOW,
      outings: [outing("2026-11-01", "announced"), outing("2026-12-01", "announced")],
      viewer: none,
    });
    assert.deepEqual(
      t.ahead.slice(0, 2).map((e) => (e.type === "ticket" ? e.outing.month : e.type)),
      ["2026-11-01", "2026-12-01"],
    );
  });
});

describe("days to the dinner", () => {
  it("counts whole days across a month end", () => {
    assert.equal(daysBetween("2026-11-30", "2026-12-02"), 2);
    assert.equal(daysBetween("2026-12-02", "2026-11-30"), -2);
  });

  it("says in N days only inside a fortnight", () => {
    assert.equal(inDaysLabel("2026-11-03", "2026-11-03"), null);
    assert.equal(inDaysLabel("2026-11-03", "2026-11-04"), "in 1 day");
    assert.equal(inDaysLabel("2026-11-03", "2026-11-14"), "in 11 days");
    assert.equal(inDaysLabel("2026-11-03", "2026-11-17"), "in 14 days");
    assert.equal(inDaysLabel("2026-11-03", "2026-11-18"), null);
  });

  it("tags the night and the draw", () => {
    assert.equal(ticketTag({ today: "2026-11-14", chosenDate: "2026-11-14", closeDay: "2026-10-22" }), "Tonight");
    assert.equal(ticketTag({ today: "2026-11-22", chosenDate: "2026-12-12", closeDay: "2026-11-22" }), "Just drawn");
    assert.equal(ticketTag({ today: "2026-11-23", chosenDate: "2026-12-12", closeDay: "2026-11-22" }), null);
  });
});

describe("the year band", () => {
  it("takes the top three by average, ignoring unrated", () => {
    const podium = topThree([
      { outingId: "a", month: "2026-01-01", place: "Bao", average: 3.75, ratingCount: 4 },
      { outingId: "b", month: "2026-02-01", place: "Padella", average: 4.6, ratingCount: 5 },
      { outingId: "c", month: "2026-03-01", place: "Kiln", average: null, ratingCount: 0 },
      { outingId: "d", month: "2026-04-01", place: "Tayyabs", average: 4.2, ratingCount: 5 },
      { outingId: "e", month: "2026-05-01", place: "Dishoom", average: 4.2, ratingCount: 6 },
    ]);
    assert.deepEqual(podium.map((p) => p.place), ["Padella", "Dishoom", "Tayyabs"]);
  });

  it("breaks a full tie by the earlier dinner", () => {
    const podium = topThree([
      { outingId: "b", month: "2026-02-01", place: "Later", average: 4, ratingCount: 2 },
      { outingId: "a", month: "2026-01-01", place: "Earlier", average: 4, ratingCount: 2 },
    ]);
    assert.deepEqual(podium.map((p) => p.place), ["Earlier", "Later"]);
  });
});

describe("the booking", () => {
  it("writes times the way people say them", () => {
    assert.equal(formatTime("19:30"), "7:30pm");
    assert.equal(formatTime("18:00"), "6:00pm");
    assert.equal(formatTime("12:15"), "12:15pm");
    assert.equal(shortTime("21:30"), "9:30");
  });

  const dinner = {
    place: "Kiln",
    area: "Soho",
    chosenDate: "2026-12-12",
    time: "19:30",
    size: 7,
  };

  it("puts the night, the time and the table in one line", () => {
    assert.equal(bookedMessage(dinner), "Reso dinner: Kiln, Soho. Sat 12 Dec at 7:30pm, table for 7.");
    assert.equal(
      bookedMessage({ ...dinner, area: null, time: null, size: null }),
      "Reso dinner: Kiln. Sat 12 Dec.",
    );
  });

  it("builds a three-hour Google Calendar entry in London time", () => {
    const url = new URL(googleCalendarUrl(dinner));
    assert.equal(url.host, "calendar.google.com");
    assert.equal(url.searchParams.get("dates"), "20261212T193000/20261212T223000");
    assert.equal(url.searchParams.get("ctz"), "Europe/London");
    assert.equal(url.searchParams.get("location"), "Kiln, Soho, London");
  });

  it("runs a late table past midnight and makes an all-day entry without a time", () => {
    const late = new URL(googleCalendarUrl({ ...dinner, chosenDate: "2026-12-31", time: "21:30" }));
    assert.equal(late.searchParams.get("dates"), "20261231T213000/20270101T003000");
    const allDay = new URL(googleCalendarUrl({ ...dinner, time: null }));
    assert.equal(allDay.searchParams.get("dates"), "20261212/20261213");
  });
});
