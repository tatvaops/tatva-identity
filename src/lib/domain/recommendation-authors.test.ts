import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { withRecommendationAuthors } from "@/lib/domain/recommendation-authors";
import type { PublicProfile, RecommendationRow } from "@/lib/types/identity";

function row(id: string, fromProfileId: string): RecommendationRow {
  return { id, fromProfileId, relationship: "Worked together on site", body: "Clear instructions.", createdAt: "2026-01-01" };
}

function person(id: string, partial: Partial<PublicProfile> = {}): PublicProfile {
  return {
    id,
    handle: `person-${id}`,
    fullName: "Asha Rao",
    headline: "Site engineer",
    avatarPath: null,
    occupationMode: "white_collar",
    ...partial,
  } as PublicProfile;
}

describe("withRecommendationAuthors", () => {
  it("names a writer the public read returned", () => {
    const [first] = withRecommendationAuthors([row("r1", "a")], [person("a", { headline: "  Site engineer " })]);
    assert.deepEqual(first.author, {
      id: "a",
      handle: "person-a",
      fullName: "Asha Rao",
      headline: "Site engineer",
      avatarPath: null,
      occupationMode: "white_collar",
    });
    assert.equal(first.body, "Clear instructions.");
  });

  it("keeps the quote and withholds a writer who is hidden or removed", () => {
    const rows = withRecommendationAuthors([row("r1", "gone"), row("r2", "a")], [person("a")]);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].author, null);
    assert.equal(rows[1].author?.id, "a");
  });

  it("withholds a writer the viewer blocked", () => {
    const [first] = withRecommendationAuthors([row("r1", "a")], [person("a")], ["a"]);
    assert.equal(first.author, null);
  });

  it("withholds a writer who has not given a name", () => {
    const rows = withRecommendationAuthors(
      [row("r1", "a"), row("r2", "b")],
      [person("a", { fullName: "New professional" }), person("b", { fullName: "  " })],
    );
    assert.deepEqual(rows.map((item) => item.author), [null, null]);
  });

  it("withholds every writer when the author read came back empty", () => {
    const [first] = withRecommendationAuthors([row("r1", "a")], []);
    assert.equal(first.author, null);
  });
});
