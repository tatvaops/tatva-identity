import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { existingThreadUrl, isValidThreadSlug, isVantageThreadUrl, type ForumLink } from "@/lib/domain/forum";

const ORIGIN = "https://vantage.withtatva.ai";
const link = (patch: Partial<ForumLink>): ForumLink => ({
  entityType: "service_brand",
  entityId: "e",
  brandId: null,
  productId: null,
  forumHubId: null,
  forumThreadId: null,
  threadSlug: null,
  canonicalUrl: null,
  status: "active",
  ...patch,
});

describe("existingThreadUrl", () => {
  it("follows canonical URLs on the Vantage origin only", () => {
    assert.equal(existingThreadUrl(link({ canonicalUrl: `${ORIGIN}/forums/aurum` }), ORIGIN), `${ORIGIN}/forums/aurum`);
    assert.equal(existingThreadUrl(link({ canonicalUrl: "https://evil.example/forums/aurum" }), ORIGIN), null);
    assert.equal(existingThreadUrl(link({ canonicalUrl: "http://vantage.withtatva.ai/forums/aurum" }), ORIGIN), null);
    assert.equal(existingThreadUrl(link({ canonicalUrl: "https://vantage.withtatva.ai.evil.example/x" }), ORIGIN), null);
    assert.equal(existingThreadUrl(link({ canonicalUrl: "https://user:pw@vantage.withtatva.ai/x" }), ORIGIN), null);
  });

  it("falls back to a validated slug", () => {
    assert.equal(
      existingThreadUrl(link({ canonicalUrl: "https://evil.example", threadSlug: "aurum-kitchens" }), ORIGIN),
      `${ORIGIN}/forums/aurum-kitchens`,
    );
    assert.equal(existingThreadUrl(link({ threadSlug: "../../admin" }), ORIGIN), null);
    assert.equal(existingThreadUrl(link({ threadSlug: "//evil.example" }), ORIGIN), null);
    assert.equal(existingThreadUrl(null, ORIGIN), null);
  });

  it("validates helpers directly", () => {
    assert.equal(isVantageThreadUrl("not a url", ORIGIN), false);
    assert.equal(isValidThreadSlug("a".repeat(201)), false);
    assert.equal(isValidThreadSlug("ok-slug-1"), true);
  });
});
