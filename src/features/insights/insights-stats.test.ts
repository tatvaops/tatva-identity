import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { UNAVAILABLE_VISIBILITY_STATS, visibilityStatsFrom } from "@/features/insights/insights-stats";

const ok = (data: unknown) => ({ data, error: null });

describe("visibilityStatsFrom", () => {
  it("reads a single stats row (bigints arrive as strings)", () => {
    assert.deepEqual(
      visibilityStatsFrom(ok([{ total_views: "42", unique_viewers: 17 }]), ok({ total_appearances: "9" })),
      { available: true, profileViews: 42, uniqueViewers: 17, searchAppearances: 9 },
    );
  });

  it("accepts scalar results", () => {
    assert.deepEqual(visibilityStatsFrom(ok(5), ok("3")), {
      available: true,
      profileViews: 5,
      uniqueViewers: null,
      searchAppearances: 3,
    });
  });

  it("treats an empty result as zero events", () => {
    assert.deepEqual(visibilityStatsFrom(ok([]), ok(null)), {
      available: true,
      profileViews: 0,
      uniqueViewers: 0,
      searchAppearances: 0,
    });
  });

  it("is unavailable, not zero, when either function is missing or fails", () => {
    const missing = { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
    assert.deepEqual(visibilityStatsFrom(missing, ok([{ total_appearances: 1 }])), UNAVAILABLE_VISIBILITY_STATS);
    assert.deepEqual(visibilityStatsFrom(ok([{ total_views: 1 }]), missing), UNAVAILABLE_VISIBILITY_STATS);
  });

  it("ignores identity-shaped or nonsense fields", () => {
    const stats = visibilityStatsFrom(ok([{ viewer_profile_id: "x", total_views: -3 }]), ok([{ query: "tiles" }]));
    assert.equal(stats.profileViews, null);
    assert.equal(stats.searchAppearances, null);
  });
});
