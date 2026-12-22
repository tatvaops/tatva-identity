import assert from "node:assert/strict";
import { test } from "node:test";
import { coverFirst, leadFeature } from "./org-card";
import { photoFirst, projectTypeLabel } from "../projects/project-card";

test("the lead card widens exactly enough to fill the tablet and desktop rows", () => {
  for (let count = 1; count <= 24; count += 1) {
    const { span, mode } = leadFeature(count);
    const tablet = span.includes("sm:col-span-2") ? 2 : 1;
    const desktop = span.includes("lg:col-span-3") ? 3 : span.includes("lg:col-span-2") ? 2 : 1;
    assert.equal((count - 1 + tablet) % 2, 0, `tablet row is full for ${count}`);
    assert.equal((count - 1 + desktop) % 3, 0, `desktop row is full for ${count}`);
    const expected = tablet > 1 && desktop > 1 ? "both" : tablet > 1 ? "sm" : desktop > 1 ? "lg" : "none";
    assert.equal(mode, expected);
    // A tablet span must be reset on desktop when desktop needs a single column.
    if (tablet > 1 && desktop === 1) assert.ok(span.includes("lg:col-span-1"));
  }
});

test("no photo cards means no feature", () => {
  assert.deepEqual(leadFeature(0), { mode: "none", span: "" });
  assert.deepEqual(leadFeature(-2), { mode: "none", span: "" });
  assert.deepEqual(leadFeature(6), { mode: "none", span: "" });
});

test("cover records lead one ordered list and keep their relative order", () => {
  const items = [
    { id: "a", coverPath: null },
    { id: "b", coverPath: "https://example.com/b.jpg" },
    { id: "c", coverPath: "" },
    { id: "d", coverPath: "https://example.com/d.jpg" },
  ];
  assert.deepEqual(coverFirst(items).ordered.map((item) => item.id), ["b", "d", "a", "c"]);
  const projects = items.map((item) => ({ id: item.id, coverImageUrl: item.coverPath }));
  assert.deepEqual(photoFirst(projects).ordered.map((item) => item.id), ["b", "d", "a", "c"]);
});

test("project type labels read as sentence case", () => {
  assert.equal(projectTypeLabel("villa"), "Villa");
  assert.equal(projectTypeLabel("civil_works"), "Civil works");
  assert.equal(projectTypeLabel("MEP"), "MEP");
});
