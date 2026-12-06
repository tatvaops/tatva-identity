import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isPostType, POST_TYPE_LABEL } from "@/lib/domain/post-types";

describe("isPostType", () => {
  it("accepts every type the composer offers and nothing else", () => {
    for (const type of Object.keys(POST_TYPE_LABEL)) assert.equal(isPostType(type), true, type);
    for (const bad of ["verified_by_tatva", "announcement", "constructor", "__proto__", "", null, 3]) {
      assert.equal(isPostType(bad), false, String(bad));
    }
  });
});
