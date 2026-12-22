import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildProjectGallery, wrapIndex } from "./project-ui-gallery";

describe("project gallery", () => {
  it("puts the cover first and skips duplicate files", () => {
    const items = buildProjectGallery("a.jpg", [
      { id: "1", storagePath: "a.jpg", caption: "Cover again", kind: "photo" },
      { id: "2", storagePath: "b.jpg", caption: "Before", kind: "before" },
      { id: "3", storagePath: "", caption: null, kind: "photo" },
      { id: "4", storagePath: "b.jpg", caption: null, kind: "after" },
    ]);
    assert.deepEqual(
      items.map((item) => item.id),
      ["cover", "2"],
    );
  });

  it("works without a cover", () => {
    assert.equal(buildProjectGallery(null, []).length, 0);
    assert.equal(buildProjectGallery("  ", [{ id: "1", storagePath: "x", caption: null, kind: "photo" }]).length, 1);
  });

  it("wraps indexes in both directions", () => {
    assert.equal(wrapIndex(-1, 4), 3);
    assert.equal(wrapIndex(4, 4), 0);
    assert.equal(wrapIndex(2, 0), 0);
  });
});
