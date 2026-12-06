import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { splitQuickAdd } from "./quick-add";

describe("the quick add's one field", () => {
  it("takes plain text as the name", () => {
    assert.deepEqual(splitQuickAdd("  Brat  "), { name: "Brat", link: "" });
  });

  it("takes a pasted link on its own as the link", () => {
    assert.deepEqual(splitQuickAdd("https://maps.app.goo.gl/AbC123"), {
      name: "",
      link: "https://maps.app.goo.gl/AbC123",
    });
  });

  it("splits a name and a link shared together", () => {
    assert.deepEqual(splitQuickAdd("Brat, https://maps.app.goo.gl/AbC123"), {
      name: "Brat",
      link: "https://maps.app.goo.gl/AbC123",
    });
    assert.deepEqual(
      splitQuickAdd("Brat\n4 Redchurch St, London E1 6JL\nhttps://maps.app.goo.gl/AbC123"),
      { name: "Brat", link: "https://maps.app.goo.gl/AbC123" },
    );
  });

  it("keeps a long Google link whole", () => {
    const link =
      "https://www.google.com/maps/place/Brat/@51.52,-0.07,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x1!8m2!3d51.5243!4d-0.0753";
    assert.deepEqual(splitQuickAdd(link), { name: "", link });
  });

  it("drops punctuation trailing a link", () => {
    assert.equal(
      splitQuickAdd("(https://maps.apple.com/place?name=Brat).").link,
      "https://maps.apple.com/place?name=Brat",
    );
  });

  it("is empty for nothing", () => {
    assert.deepEqual(splitQuickAdd("   "), { name: "", link: "" });
  });
});
