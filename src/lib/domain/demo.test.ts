import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { isDemoRecordId } from "@/lib/domain/demo";

describe("isDemoRecordId", () => {
  it("recognises the fixed ids used by the demo seed", () => {
    for (const id of [
      "a0000000-0000-4000-8000-000000000001",
      "b0000000-0000-4000-8000-000000000008",
      "aa000000-0000-4000-8000-000000000004",
      "F0000000-0000-4000-8000-000000000005",
    ]) {
      assert.equal(isDemoRecordId(id), true, id);
    }
  });

  it("does not mistake live records for demo ones", () => {
    for (let i = 0; i < 2000; i += 1) {
      assert.equal(isDemoRecordId(randomUUID()), false);
    }
    for (const id of ["", null, undefined, "a0000000", "a0000000-0000-4000-8000-00000000000x", "a00000000-0000-4000-8000-00000000001"]) {
      assert.equal(isDemoRecordId(id), false, String(id));
    }
  });
});
