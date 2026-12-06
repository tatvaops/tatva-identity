import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ACTION_LIMITS,
  applicationAllowsMessaging,
  firstNotificationInWindow,
  isUniqueViolation,
  notifyOnceKey,
} from "@/lib/actions/action-guards";

describe("action guards", () => {
  it("recognises unique violations by code or message only", () => {
    assert.equal(isUniqueViolation({ code: "23505", message: "x" }), true);
    assert.equal(isUniqueViolation({ message: 'duplicate key value violates unique constraint "follows_person_unique"' }), true);
    assert.equal(isUniqueViolation({ code: "42501", message: "permission denied for table follows" }), false);
    assert.equal(isUniqueViolation(null), false);
  });

  it("allows staff to message only a live application on that listing", () => {
    assert.equal(applicationAllowsMessaging(null), false);
    assert.equal(applicationAllowsMessaging({ status: "withdrawn" }), false);
    for (const status of ["submitted", "shortlisted", "interview", "accepted", "rejected"]) {
      assert.equal(applicationAllowsMessaging({ status }), true, status);
    }
  });

  it("has a positive, bounded limit for every notifying action", () => {
    for (const [name, limit] of Object.entries(ACTION_LIMITS)) {
      assert.ok(limit.max > 0 && limit.max <= 120, name);
      assert.ok(limit.windowMs >= 60_000, name);
    }
    assert.ok(ACTION_LIMITS.recommend.max <= 10, "recommendations are rare by nature");
  });

  it("notifies once per actor, kind and target within the window", async () => {
    const counts = new Map<string, number>();
    const limiter = async (opts: { key: string; max: number }) => {
      const next = (counts.get(opts.key) ?? 0) + 1;
      counts.set(opts.key, next);
      return { ok: next <= opts.max };
    };
    assert.equal(await firstNotificationInWindow("follow", "a", "b", limiter), true);
    assert.equal(await firstNotificationInWindow("follow", "a", "b", limiter), false);
    assert.equal(await firstNotificationInWindow("follow", "a", "c", limiter), true);
    assert.equal(await firstNotificationInWindow("reaction", "a", "b", limiter), true);
    assert.equal(notifyOnceKey("follow", "a", "b"), "notify-once:follow:a:b");
  });
});
