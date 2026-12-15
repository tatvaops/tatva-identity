import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { commandSearchHref, filterCommands } from "./command-palette";

describe("command palette", () => {
  it("matches a destination by its label", () => {
    const hits = filterCommands("gig");
    assert.ok(hits.some((item) => item.href === "/gigs"));
    assert.ok(hits.some((item) => item.href === "/gig-workers"));
    assert.equal(hits.some((item) => item.href === "/settings"), false);
  });

  it("offers a search only after two characters", () => {
    assert.equal(commandSearchHref(" a "), null);
    assert.equal(commandSearchHref("site"), "/search?q=site");
  });
});
