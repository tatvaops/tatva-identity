import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { forumMappingPatch } from "./mapping-patch";

const NOW = new Date("2026-12-01T00:00:00.000Z");

describe("forumMappingPatch", () => {
  it("writes only the fields that were sent", () => {
    const patch = forumMappingPatch({ forum_hub_id: "hub-1" }, { thread_slug: "steel-prices", canonical_url: null }, NOW);
    assert.deepEqual(patch, { status: "active", updated_at: NOW.toISOString(), forum_hub_id: "hub-1" });
    assert.equal("thread_slug" in patch, false);
    assert.equal("canonical_url" in patch, false);
  });

  it("keeps an existing mapping active when a partial payload omits the thread", () => {
    const patch = forumMappingPatch({}, { thread_slug: null, canonical_url: "https://forums.example/t/1" }, NOW);
    assert.equal(patch.status, "active");
  });

  it("lets an explicit null or empty string clear a field", () => {
    const patch = forumMappingPatch({ thread_slug: null, canonical_url: "" }, { thread_slug: "a", canonical_url: "b" }, NOW);
    assert.equal(patch.thread_slug, null);
    assert.equal(patch.canonical_url, null);
    assert.equal(patch.status, "pending");
  });

  it("marks a new mapping active only when it has a thread slug or URL", () => {
    assert.equal(forumMappingPatch({ thread_slug: "new-thread" }, null, NOW).status, "active");
    assert.equal(forumMappingPatch({ forum_hub_id: "hub" }, null, NOW).status, "pending");
  });
});
