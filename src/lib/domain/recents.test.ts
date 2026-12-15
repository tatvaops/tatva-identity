import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { rememberRecent, rememberSearch } from "./recents";

describe("recents", () => {
  it("moves a repeat to the front and caps the list", () => {
    const next = rememberRecent(
      [
        { id: "a", title: "A" },
        { id: "b", title: "B" },
      ],
      { id: "b", title: "B2" },
      2,
    );
    assert.deepEqual(
      next.map((item) => item.id),
      ["b", "a"],
    );
    assert.equal(next[0]?.title, "B2");
  });

  it("ignores a search that is too short", () => {
    assert.deepEqual(rememberSearch([{ id: "site", query: "site" }], " "), [{ id: "site", query: "site" }]);
  });
});
