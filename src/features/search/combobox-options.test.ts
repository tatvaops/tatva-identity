import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildSearchOptionGroups, moveActiveIndex, type DiscoveryHit } from "./combobox-options";

const hit = (id: string): DiscoveryHit => ({ id, href: `/x/${id}`, title: `Title ${id}`, subtitle: null });
const specs = [
  { key: "people", label: "People" },
  { key: "jobs", label: "Jobs" },
] as const;

describe("buildSearchOptionGroups", () => {
  it("shows recent searches only while the query is empty", () => {
    const empty = buildSearchOptionGroups("", ["tiler"], null, specs);
    assert.equal(empty.length, 1);
    assert.equal(empty[0]?.label, "Recent searches");
    assert.deepEqual(empty[0]?.options[0], { kind: "recent", key: "recent:tiler", label: "tiler", query: "tiler" });
    assert.equal(buildSearchOptionGroups("  pune ", ["tiler"], null, specs).length, 0);
  });

  it("drops empty discovery groups and caps each group at three hits", () => {
    const groups = buildSearchOptionGroups(
      "",
      [],
      { people: [hit("a"), hit("b"), hit("c"), hit("d")], jobs: [] },
      specs,
    );
    assert.equal(groups.length, 1);
    assert.equal(groups[0]?.key, "people");
    assert.equal(groups[0]?.options.length, 3);
    assert.deepEqual(groups[0]?.options[0], {
      kind: "hit",
      key: "people:a",
      label: "Title a",
      subtitle: null,
      href: "/x/a",
    });
  });

  it("returns nothing when there is no data", () => {
    assert.deepEqual(buildSearchOptionGroups("", [], null, specs), []);
  });
});

describe("moveActiveIndex", () => {
  it("returns -1 when there are no options", () => {
    assert.equal(moveActiveIndex(0, 0, "ArrowDown"), -1);
    assert.equal(moveActiveIndex(-1, 0, "End"), -1);
  });

  it("moves down and wraps to the first option", () => {
    assert.equal(moveActiveIndex(-1, 3, "ArrowDown"), 0);
    assert.equal(moveActiveIndex(0, 3, "ArrowDown"), 1);
    assert.equal(moveActiveIndex(2, 3, "ArrowDown"), 0);
  });

  it("moves up and wraps to the last option", () => {
    assert.equal(moveActiveIndex(-1, 3, "ArrowUp"), 2);
    assert.equal(moveActiveIndex(2, 3, "ArrowUp"), 1);
    assert.equal(moveActiveIndex(0, 3, "ArrowUp"), 2);
  });

  it("jumps with Home and End and recovers from a stale index", () => {
    assert.equal(moveActiveIndex(1, 3, "Home"), 0);
    assert.equal(moveActiveIndex(1, 3, "End"), 2);
    assert.equal(moveActiveIndex(7, 3, "ArrowDown"), 0);
    assert.equal(moveActiveIndex(7, 3, "ArrowUp"), 2);
  });
});
