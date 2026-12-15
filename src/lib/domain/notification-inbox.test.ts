import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { notificationMatches, parseNotificationFilter } from "./notification-inbox";

describe("notification inbox", () => {
  it("keeps unknown filters on the full list", () => {
    assert.equal(parseNotificationFilter("nope"), "all");
    assert.equal(parseNotificationFilter("unread"), "unread");
  });

  it("matches unread and opportunity kinds separately", () => {
    const unread = { kind: "job_application", readAt: null };
    const read = { kind: "follow", readAt: "2026-01-01T00:00:00.000Z" };
    assert.equal(notificationMatches(unread, "unread"), true);
    assert.equal(notificationMatches(read, "unread"), false);
    assert.equal(notificationMatches(unread, "opportunity"), true);
    assert.equal(notificationMatches(read, "network"), true);
  });
});
