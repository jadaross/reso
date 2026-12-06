import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  REMINDERS,
  averageStars,
  copyFor,
  dueKinds,
  fillPlaceholders,
  formatTime,
  hasntVoted,
  isEnabled,
  kindsDueOn,
  notInYet,
  pickerAudience,
  placeholderValues,
  theLastOne,
  wentUnrated,
  wordingFor,
  type MessageFacts,
  type OutingState,
  type ReminderSetting,
} from "./reminders";
import {
  calendarFile,
  calendarFileName,
  escapeText,
  foldLine,
  localStamp,
} from "./reminders-calendar";

// January 2027's Outing: opens 1 Dec, Close Day 22 Dec.
const open: OutingState = {
  month: "2027-01-01",
  status: "open",
  kind: "restaurant",
  chosenDate: null,
  hasPlace: false,
  booked: false,
  inTier: 4,
  total: 6,
  notIn: 3,
  ratings: 0,
};

const settled: OutingState = {
  ...open,
  status: "announced",
  chosenDate: "2027-01-16",
  hasPlace: true,
  notIn: 0,
};

const past: OutingState = { ...settled, status: "done", ratings: 4 };

const none = new Map<string, ReminderSetting>();

function due(state: OutingState, today: string) {
  return kindsDueOn(state, today);
}

describe("the reminder table", () => {
  it("has every kind from ticket 42 exactly once", () => {
    const kinds = REMINDERS.map((reminder) => reminder.kind);
    assert.equal(kinds.length, 23);
    assert.equal(new Set(kinds).size, 23);
  });

  it("starts with only months-ahead, vote-lastday and rate-again off", () => {
    const off = REMINDERS.filter((reminder) => !reminder.defaultOn).map((r) => r.kind);
    assert.deepEqual(off.sort(), ["months-ahead", "rate-again", "vote-lastday"]);
  });

  it("only uses the placeholders the Admin is told about", () => {
    for (const { template } of REMINDERS) {
      for (const match of `${template.title} ${template.body}`.matchAll(/\{(\w+)\}/g)) {
        assert.ok(
          ["month", "next", "place", "date", "time", "tier", "n", "total", "name"].includes(
            match[1],
          ),
          match[1],
        );
      }
    }
  });

  it("chases only the people not in yet when the month is closing", () => {
    const closing = REMINDERS.find((reminder) => reminder.kind === "closing-soon")!;
    assert.equal(closing.audience, "not-in-yet");
  });
});

describe("what is due before the draw", () => {
  it("opens the month and the vote on the 1st, and nothing else", () => {
    assert.deepEqual(due(open, "2026-12-01").sort(), ["opened", "vote-open"]);
  });

  it("asks for places on the 5th and nights on the 8th", () => {
    assert.ok(!due(open, "2026-12-04").includes("stock-up"));
    assert.ok(due(open, "2026-12-05").includes("stock-up"));
    assert.ok(!due(open, "2026-12-07").includes("nights-early"));
    assert.ok(due(open, "2026-12-08").includes("nights-early"));
  });

  it("does not ask a dinner party for places", () => {
    const party = { ...open, kind: "party" as const, inTier: 0 };
    assert.ok(!due(party, "2026-12-05").includes("stock-up"));
    assert.ok(!due(party, "2026-12-15").includes("empty-draw"));
  });

  it("warns about an empty draw on the 15th only when the tier is empty", () => {
    assert.ok(!due(open, "2026-12-15").includes("empty-draw"));
    assert.ok(due({ ...open, inTier: 0 }, "2026-12-15").includes("empty-draw"));
    assert.ok(!due({ ...open, inTier: 0 }, "2026-12-14").includes("empty-draw"));
  });

  it("counts down to Close Day: 15th, 20th, 21st", () => {
    assert.ok(due(open, "2026-12-15").includes("last-call"));
    assert.ok(!due(open, "2026-12-19").includes("closing-soon"));
    assert.ok(due(open, "2026-12-20").includes("closing-soon"));
    assert.ok(!due(open, "2026-12-20").includes("nights-lastday"));
    assert.ok(due(open, "2026-12-21").includes("nights-lastday"));
  });

  it("is due on or after its day, so a missed run catches up", () => {
    assert.ok(due(open, "2026-12-10").includes("stock-up"));
  });

  it("finds the last one only when exactly one person is left", () => {
    assert.ok(!due(open, "2026-12-03").includes("last-one"));
    assert.ok(due({ ...open, notIn: 1 }, "2026-12-03").includes("last-one"));
    assert.ok(!due({ ...open, notIn: 0 }, "2026-12-03").includes("last-one"));
  });

  it("looks at the months ahead on the 1st of a quarter only", () => {
    // February's Outing opens on 1 January.
    const february = { ...open, month: "2027-02-01" };
    assert.ok(due(february, "2027-01-01").includes("months-ahead"));
    assert.ok(!due(open, "2026-12-01").includes("months-ahead"));
  });

  it("chases the vote on the last day of the month, even once the month is drawn", () => {
    assert.ok(!due(open, "2026-12-30").includes("vote-lastday"));
    assert.ok(due(settled, "2026-12-31").includes("vote-lastday"));
    // Not for a month that has already begun.
    assert.ok(!due(settled, "2027-01-02").includes("vote-lastday"));
  });
});

describe("what is due after the draw", () => {
  it("announces, and tells whoever added the place", () => {
    const today = due(settled, "2026-12-22");
    assert.ok(today.includes("announced"));
    assert.ok(today.includes("your-pick"));
    assert.ok(!today.includes("book-nudge"));
  });

  it("does not tell an old picker their place was drawn weeks later", () => {
    assert.ok(!due(settled, "2027-01-05").includes("your-pick"));
  });

  it("chases the booking three days after the draw while unbooked", () => {
    assert.ok(due(settled, "2026-12-25").includes("book-nudge"));
    assert.ok(!due({ ...settled, booked: true }, "2026-12-25").includes("book-nudge"));
  });

  it("asks a dinner party for a host instead", () => {
    const party = { ...settled, kind: "party" as const, hasPlace: false };
    const today = due(party, "2026-12-25");
    assert.ok(today.includes("host-needed"));
    assert.ok(!today.includes("book-nudge"));
    assert.ok(!today.includes("your-pick"));
  });

  it("reminds the table a week before, the day before and on the day", () => {
    assert.ok(!due(settled, "2027-01-08").includes("week-before"));
    assert.ok(due(settled, "2027-01-09").includes("week-before"));
    assert.ok(due(settled, "2027-01-15").includes("day-before"));
    assert.ok(!due(settled, "2027-01-15").includes("dinner-day"));
    assert.ok(due(settled, "2027-01-16").includes("dinner-day"));
  });
});

describe("what is due after the dinner", () => {
  it("asks for stars the morning after, and again three days on", () => {
    assert.ok(due(past, "2027-01-17").includes("rate"));
    assert.ok(!due(past, "2027-01-18").includes("rate-again"));
    assert.ok(due(past, "2027-01-19").includes("rate-again"));
  });

  it("gives the verdict a week after, if anyone rated it", () => {
    assert.ok(due(past, "2027-01-23").includes("verdict"));
    assert.ok(!due({ ...past, ratings: 0 }, "2027-01-23").includes("verdict"));
  });

  it("leaves old dinners alone", () => {
    assert.deepEqual(due(past, "2027-03-01"), []);
  });
});

describe("the Admin's switches", () => {
  it("never makes a disabled kind due", () => {
    const off = new Map([["opened", { enabled: false, title: null, body: null }]]);
    assert.ok(!dueKinds(open, "2026-12-01", off).includes("opened"));
    assert.ok(dueKinds(open, "2026-12-01", none).includes("opened"));
  });

  it("can turn on a kind that is off by default", () => {
    const on = new Map([["rate-again", { enabled: true, title: null, body: null }]]);
    assert.ok(!dueKinds(past, "2027-01-19", none).includes("rate-again"));
    assert.ok(dueKinds(past, "2027-01-19", on).includes("rate-again"));
    assert.equal(isEnabled("rate-again", on), true);
  });
});

describe("placeholders", () => {
  const values = {
    month: "January",
    place: "Kiln",
    date: "Sat 16 Jan",
    time: "",
    n: "4",
    total: "6",
  };

  it("fills in what it knows", () => {
    assert.equal(fillPlaceholders("{place}, {date}", values), "Kiln, Sat 16 Jan");
    assert.equal(fillPlaceholders("{n} of {total} are in", values), "4 of 6 are in");
  });

  it("drops placeholders it does not know", () => {
    assert.equal(fillPlaceholders("Hello {nobody} {month}", values), "Hello January");
  });

  it("tidies the gap a missing value leaves", () => {
    assert.equal(fillPlaceholders("{date} at {time}.", values), "Sat 16 Jan.");
    assert.equal(fillPlaceholders("{date}, {time}.", values), "Sat 16 Jan.");
  });

  it("writes times the way people say them", () => {
    assert.equal(formatTime("19:30"), "7:30pm");
    assert.equal(formatTime("19:00"), "7pm");
    assert.equal(formatTime("12:15"), "12:15pm");
    assert.equal(formatTime(null), "");
  });
});

describe("wording", () => {
  const facts: MessageFacts = {
    month: "2027-01-01",
    place: "Kiln",
    party: false,
    answered: 4,
    total: 6,
    announcement: "January: Kiln — Saturday 16 January. 6 of us.",
    inTier: 3,
    tierLabel: "expensive",
    tier: "high",
    chosenDate: "2027-01-16",
    pickedBy: "Jack",
    booked: true,
    time: "19:30",
    bookedFor: 7,
    heads: 8,
    voted: 2,
    stars: 4.4,
  };

  it("knows what each placeholder means for each kind", () => {
    const values = placeholderValues("vote-lastday", facts);
    assert.equal(values.next, "February");
    assert.equal(values.n, "2");
    assert.equal(placeholderValues("verdict", facts).n, "4.4");
    assert.equal(placeholderValues("stock-up", facts).tier, "£££");
    assert.equal(placeholderValues("your-pick", facts).name, "Jack");
  });

  it("uses the built-in wording when the Admin has not written any", () => {
    assert.deepEqual(wordingFor("opened", facts, undefined), copyFor("opened", facts));
    assert.equal(copyFor("vote-open", facts).title, "Vote on February");
    assert.equal(copyFor("verdict", facts).title, "Kiln scored 4.4");
    assert.equal(copyFor("dinner-day", facts).body, "7:30pm, table for 8.");
  });

  it("uses the Admin's title and message, filled in", () => {
    const copy = wordingFor("opened", facts, {
      enabled: true,
      title: "{month} has begun",
      body: null,
    });
    assert.equal(copy.title, "January has begun");
    assert.equal(copy.body, copyFor("opened", facts).body);
  });

  it("says who booked, when, and for how many", () => {
    const copy = copyFor("booked", { ...facts, name: "Jada" });
    assert.equal(copy.title, "Kiln is booked");
    assert.equal(copy.body, "Jada booked it for Sat 16 Jan at 7:30pm, table for 7.");
  });

  it("tells the booker the new headcount against the booking", () => {
    const copy = copyFor("headcount", { ...facts, name: "Sophie" });
    assert.equal(copy.title, "Now 8 for Kiln");
    assert.match(copy.body, /booked for 7/);
  });

  it("never prints null", () => {
    const empty = { ...facts, place: null, chosenDate: null, time: null, stars: null };
    for (const { kind } of REMINDERS) {
      const copy = copyFor(kind, empty);
      assert.doesNotMatch(`${copy.title} ${copy.body}`, /null|undefined|\{/, kind);
    }
  });
});

describe("who hears it", () => {
  it("chases only the people not in yet", () => {
    assert.deepEqual(notInYet(["a", "b", "c"], ["b"]), ["a", "c"]);
  });

  it("finds the last one only when there is exactly one", () => {
    assert.deepEqual(theLastOne(["a", "b", "c"], ["a", "b"]), ["c"]);
    assert.deepEqual(theLastOne(["a", "b", "c"], ["a"]), []);
  });

  it("finds who hasn't voted and who hasn't rated", () => {
    assert.deepEqual(hasntVoted(["a", "b"], ["a"]), ["b"]);
    assert.deepEqual(wentUnrated(["a", "b", "c"], ["c"]), ["a", "b"]);
  });

  it("sends the booking nudge to the Admins when the picker has left", () => {
    assert.deepEqual(pickerAudience({ id: "p", archived: false }, ["x"], true), ["p"]);
    assert.deepEqual(pickerAudience({ id: "p", archived: true }, ["x"], true), ["x"]);
    assert.deepEqual(pickerAudience({ id: "p", archived: true }, ["x"], false), []);
  });

  it("averages the stars to one place", () => {
    assert.equal(averageStars([4, 5, 4, 5, 4]), 4.4);
    assert.equal(averageStars([]), null);
  });
});

describe("the calendar file", () => {
  const dinner = {
    outingId: "0b9c3c1e-1111-4222-8333-444455556666",
    month: "2027-01-01",
    chosenDate: "2027-01-16",
    time: "19:30",
    summary: "Kiln",
    location: "Kiln, 58 Brewer St, London",
    description: "January: Kiln — Saturday 16 January. 6 of us.",
  };

  it("is one three-hour event in London time", () => {
    const ics = calendarFile(dinner, new Date("2026-12-06T10:00:00Z"));
    assert.match(ics, /DTSTART;TZID=Europe\/London:20270116T193000\r\n/);
    assert.match(ics, /DTEND;TZID=Europe\/London:20270116T223000\r\n/);
    assert.match(ics, /TZID:Europe\/London/);
    assert.equal(ics.match(/BEGIN:VEVENT/g)?.length, 1);
    assert.match(ics, /LOCATION:Kiln\\, 58 Brewer St\\, London/);
  });

  it("runs past midnight when it starts late", () => {
    assert.equal(localStamp("2027-01-31", "22:00", 3), "20270201T010000");
  });

  it("assumes half seven when no time was booked", () => {
    assert.match(
      calendarFile({ ...dinner, time: null }),
      /DTSTART;TZID=Europe\/London:20270116T193000/,
    );
  });

  it("escapes text and folds long lines", () => {
    assert.equal(escapeText("a;b,c\\d\ne"), "a\\;b\\,c\\\\d\\ne");
    const folded = foldLine(`DESCRIPTION:${"x".repeat(200)}`);
    for (const line of folded.split("\r\n")) assert.ok(line.length <= 75);
  });

  it("is named for the month", () => {
    assert.equal(calendarFileName("2027-01-01"), "reso-2027-01.ics");
  });
});
