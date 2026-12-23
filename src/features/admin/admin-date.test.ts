import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { adminDate } from "@/features/admin/admin-date";

describe("adminDate", () => {
  it("formats in India time whatever the runtime's zone is", () => {
    const original = process.env.TZ;
    try {
      const seen = new Set<string>();
      for (const zone of ["UTC", "Asia/Kolkata", "America/Los_Angeles"]) {
        process.env.TZ = zone;
        seen.add(adminDate("2026-12-14T20:10:00Z"));
      }
      assert.equal(seen.size, 1);
      const [text] = [...seen];
      assert.match(text, /15 Dec 2026/);
      assert.match(text, /1:40/);
      assert.match(text, /1:40\u00a0am$/);
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });

  it("shows a dash for a missing or unreadable time", () => {
    assert.equal(adminDate(null), "\u2014");
    assert.equal(adminDate(undefined), "\u2014");
    assert.equal(adminDate("not a date"), "\u2014");
  });
});
