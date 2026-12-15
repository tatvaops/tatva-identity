import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { postedAgo } from "./posted-ago";

const NOW = Date.parse("2026-12-14T12:00:00.000Z");

describe("postedAgo", () => {
  it("rejects a timestamp that cannot be read", () => {
    assert.equal(postedAgo("not-a-date", NOW), null);
  });

  it("labels the last minute as just now", () => {
    assert.equal(postedAgo("2026-12-14T11:59:40.000Z", NOW), "Just now");
  });

  it("counts hours and days from the clock it is given", () => {
    assert.equal(postedAgo("2026-12-14T09:00:00.000Z", NOW), "3 hours ago");
    assert.equal(postedAgo("2026-12-12T12:00:00.000Z", NOW), "2 days ago");
  });
});
