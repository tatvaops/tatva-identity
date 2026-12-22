import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { editorFromHref } from "./editor-events";
import { PASSPORT_EDITORS, passportEditHref } from "@/lib/domain/passport-links";

describe("editorFromHref", () => {
  it("reads the window every passport edit link opens", () => {
    for (const editor of PASSPORT_EDITORS) {
      assert.equal(editorFromHref(passportEditHref(editor)), editor);
    }
  });

  it("ignores links without a known window", () => {
    assert.equal(editorFromHref("/passport"), null);
    assert.equal(editorFromHref("/passport?section=references"), null);
    assert.equal(editorFromHref("/passport/documents"), null);
    assert.equal(editorFromHref("/passport?section=identity&edit=nonsense"), null);
    assert.equal(editorFromHref("/settings#profile"), null);
  });

  it("reads the query before any hash", () => {
    assert.equal(editorFromHref("/passport?section=skills&edit=skill#top"), "skill");
    assert.equal(editorFromHref("/passport#edit=skill"), null);
  });
});
