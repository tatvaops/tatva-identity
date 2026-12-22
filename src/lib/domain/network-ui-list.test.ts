import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filterRows, filterSaved, groupByInitial, initialLetter, savedFacets, sortRows, sortSavedNewest } from "./network-ui-list";

const row = (id: string, name: string, searchText = "") => ({ id, name, searchText });

describe("network list tools", () => {
  const people = [row("1", "zoya Khan", "Mumbai electrician"), row("2", "Ánil Mehta", "Pune"), row("3", "8th Street Crew"), row("4", "Amit Shah")];

  it("searches name and public facts", () => {
    assert.deepEqual(filterRows(people, "mumbai").map((r) => r.id), ["1"]);
    assert.deepEqual(filterRows(people, "anil").map((r) => r.id), ["2"]);
    assert.equal(filterRows(people, "").length, 4);
  });

  it("sorts by name both ways, case and accent insensitive", () => {
    assert.deepEqual(sortRows(people, "name-asc").map((r) => r.id), ["3", "4", "2", "1"]);
    assert.deepEqual(sortRows(people, "name-desc").map((r) => r.id), ["1", "2", "4", "3"]);
  });

  it("groups sorted rows by initial letter", () => {
    assert.equal(initialLetter("Ánil"), "A");
    assert.equal(initialLetter("8th"), "#");
    assert.deepEqual(
      groupByInitial(sortRows(people, "name-asc")).map((g) => [g.letter, g.rows.length]),
      [
        ["#", 1],
        ["A", 2],
        ["Z", 1],
      ],
    );
  });
});

describe("saved board", () => {
  const saved = [
    { ...row("a", "Asha Rao"), kind: "profile" as const, savedAt: "2026-12-01T00:00:00Z" },
    { ...row("b", "Metro Line 3", "Mumbai"), kind: "project" as const, savedAt: "2026-12-10T00:00:00Z" },
    { ...row("c", "Site engineer"), kind: "job" as const, savedAt: "2026-12-05T00:00:00Z" },
  ];

  it("counts only kinds that have items, in a fixed order", () => {
    assert.deepEqual(
      savedFacets(saved).map((f) => [f.kind, f.count]),
      [
        ["profile", 1],
        ["project", 1],
        ["job", 1],
      ],
    );
  });

  it("filters by kind and query, newest first", () => {
    assert.deepEqual(filterSaved(saved, { kind: "project", query: "" }).map((r) => r.id), ["b"]);
    assert.deepEqual(filterSaved(saved, { kind: "all", query: "mumbai" }).map((r) => r.id), ["b"]);
    assert.deepEqual(sortSavedNewest(saved).map((r) => r.id), ["b", "c", "a"]);
  });
});
