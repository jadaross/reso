import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  bestNight,
  freeWithMine,
  listNames,
  namesOn,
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
