import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  bestNight,
  freeWithMine,
  listNames,
  namesOn,
  nightsInfo,
  notInYet,
  waitingLine,
} from "./nights";

const DEC = "2026-12-01";
const people = [
  { id: "a", name: "Jack Hale" },
  { id: "b", name: "Lottie Park" },
  { id: "c", name: "Scotty Moore" },
  { id: "d", name: "Sophie Bell" },
];

describe("the best night", () => {
  it("is the night most people are free", () => {
    const best = bestNight(DEC, {
      "2026-12-03": ["a"],
      "2026-12-08": ["a", "b", "c"],
      "2026-12-09": ["a", "b"],
    });
    assert.deepEqual(best, { day: "2026-12-08", count: 3 });
  });

  it("breaks a tie the way Close Day does: Friday or Saturday, then earliest", () => {
    // 1 Dec 2026 is a Tuesday, 4 Dec a Friday.
    assert.equal(
      bestNight(DEC, { "2026-12-01": ["a", "b"], "2026-12-04": ["a", "b"] })?.day,
      "2026-12-04",
    );
    assert.equal(
      bestNight(DEC, { "2026-12-02": ["a", "b"], "2026-12-01": ["c", "d"] })?.day,
      "2026-12-01",
    );
  });

  it("is nothing when nobody has tapped", () => {
    assert.equal(bestNight(DEC, {}), null);
  });

  it("ignores days outside the month", () => {
    assert.equal(bestNight(DEC, { "2027-01-01": ["a", "b", "c"] }), null);
  });
});

describe("the viewer's own nights", () => {
  it("replace what the server said about the viewer", () => {
    const free = freeWithMine(
      DEC,
      { "2026-12-04": ["a", "b"], "2026-12-05": ["b"] },
      "b",
      new Set(["2026-12-05", "2026-12-06"]),
    );
    assert.deepEqual(free, {
      "2026-12-04": ["a"],
      "2026-12-05": ["b"],
      "2026-12-06": ["b"],
    });
  });
});

describe("who is free, and who is not in yet", () => {
  it("names people in the Group's order, in full", () => {
    assert.deepEqual(namesOn("2026-12-04", { "2026-12-04": ["c", "a"] }, people), [
      "Jack Hale",
      "Scotty Moore",
    ]);
  });

  it("lists everyone who has tapped nothing in the month", () => {
    assert.deepEqual(notInYet(DEC, { "2026-12-04": ["a"], "2027-01-02": ["b"] }, people), [
      "Lottie Park",
      "Scotty Moore",
      "Sophie Bell",
    ]);
  });

  it("says so once everyone is in", () => {
    const all = { "2026-12-04": ["a", "b", "c", "d"] };
    assert.equal(waitingLine(notInYet(DEC, all, people)), "Everyone’s in");
  });

  it("reads like a sentence", () => {
    assert.equal(listNames([]), "");
    assert.equal(listNames(["Jack"]), "Jack");
    assert.equal(listNames(["Jack", "Sophie"]), "Jack and Sophie");
    assert.equal(
      waitingLine(["Jack", "Scotty", "Sophie"]),
      "Not in yet: Jack, Scotty and Sophie",
    );
  });
});

describe("nightsInfo", () => {
  const people = [
    { id: "a", name: "Jada" },
    { id: "b", name: "Lottie" },
    { id: "c", name: "Sienna" },
  ];
  const free = { "2027-01-22": ["a", "b"], "2027-01-23": ["a"] };

  it("names the ringed night as the best, never a day you are just looking at", () => {
    const best = bestNight("2027-01-01", free);
    const info = nightsInfo(best, "2027-01-23", free, people);
    assert.deepEqual(info.best, { day: "2027-01-22", names: ["Jada", "Lottie"] });
    assert.deepEqual(info.looking, { day: "2027-01-23", names: ["Jada"] });
  });

  it("calls nothing the best until two people share a night, matching the ring", () => {
    const lone = { "2027-01-23": ["a"] };
    const info = nightsInfo(bestNight("2027-01-01", lone), null, lone, people);
    assert.equal(info.best, null);
  });

  it("does not repeat the best night as the day you are looking at", () => {
    const info = nightsInfo(bestNight("2027-01-01", free), "2027-01-22", free, people);
    assert.equal(info.looking, null);
  });
});
