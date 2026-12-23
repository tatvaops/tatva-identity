import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatIndianDate,
  presentBrandPerformance,
  presentBrandReviewPulse,
  presentBrandStrength,
  summariseBrandReviews,
  type AiReviewRow,
} from "./brand-evidence";

const ORG = "b0000000-0000-4000-8000-000000000007";
const OTHER = "b0000000-0000-4000-8000-000000000008";

describe("brand review stats", () => {
  it("derive the rating and count from review rows, not from typed numbers", () => {
    const stats = summariseBrandReviews([
      { organisation_id: ORG, rating: 4 },
      { organisation_id: ORG, rating: "5" },
      { organisation_id: ORG, rating: 4.5 },
      { organisation_id: OTHER, rating: 3 },
    ]);
    assert.deepEqual(stats.get(ORG), { averageRating: 4.5, reviewCount: 3 });
    assert.deepEqual(stats.get(OTHER), { averageRating: 3, reviewCount: 1 });
  });

  it("have no rating without reviews, and ignore impossible ratings", () => {
    const stats = summariseBrandReviews([
      { organisation_id: ORG, rating: null },
      { organisation_id: ORG, rating: 9 },
      { organisation_id: ORG, rating: "x" },
    ]);
    assert.equal(stats.get(ORG), undefined);
  });
});

describe("brand review pulse", () => {
  const settings = { ai_review_source: "vantage_forum", ai_review_enabled: true, minimum_source_count: 3 };
  const model = (refs: string[], extra: Partial<AiReviewRow> = {}): AiReviewRow => ({
    origin: "model",
    source_kind: "vantage_forum",
    summary: "Buyers mention clean handovers.",
    source_refs: refs,
    overall_sentiment_pct: 81,
    confidence_label: "medium",
    source_href: "/forums/aurum",
    generated_at: "2026-11-01T00:00:00Z",
    ...extra,
  });

  it("presents operator-typed text as an operator note, never as AI, with no source count", () => {
    const pulse = presentBrandReviewPulse(
      { origin: "operator", source_kind: "vantage_forum", summary: "Typed summary", source_refs: [], generated_at: "2026-11-30T20:00:00Z" },
      settings,
      "vantage_forum",
    );
    assert.deepEqual(pulse, { state: "operator_note", sourceLabel: "The Tatva team", summary: "Typed summary", writtenOn: "1 Dec 2026" });
    assert.equal("sourceCount" in pulse, false);
  });

  it("treats rows without an origin (written before provenance existed) as operator notes", () => {
    const pulse = presentBrandReviewPulse({ source_kind: "vantage_forum", summary: "Old typed text" }, settings, "vantage_forum");
    assert.equal(pulse.state, "operator_note");
  });

  it("shows a model summary only with enough distinct linked sources, counting the links", () => {
    assert.deepEqual(presentBrandReviewPulse(model(["a", "a", "b"]), settings, "vantage_forum"), {
      state: "low_evidence",
      sourceLabel: "Source: Vantage Forum discussions",
    });
    const ready = presentBrandReviewPulse(model(["a", "b", "c"]), settings, "vantage_forum");
    assert.equal(ready.state, "ai");
    if (ready.state !== "ai") return;
    assert.equal(ready.sourceCount, 3);
    assert.equal(ready.sentimentPct, 81);
    assert.equal(ready.sourceHref, "/forums/aurum");
  });

  it("never passes below-threshold, disabled or mismatched text through", () => {
    const low = presentBrandReviewPulse(model(["a"]), settings, "vantage_forum");
    assert.equal("summary" in low, false);
    const disabled = presentBrandReviewPulse(model(["a", "b", "c"]), { ...settings, ai_review_enabled: false }, "vantage_forum");
    assert.deepEqual(disabled, { state: "disabled", sourceLabel: "Source: Vantage Forum discussions" });
    const mismatch = presentBrandReviewPulse(model(["a", "b", "c"], { source_kind: "google_reviews" }), settings, "vantage_forum");
    assert.equal(mismatch.state, "low_evidence");
    const held = presentBrandReviewPulse(model(["a", "b", "c"]), { ...settings, manual_review_required: true }, "vantage_forum");
    assert.equal(held.state, "low_evidence");
    const noSettings = presentBrandReviewPulse(model(["a", "b", "c", "d", "e"]), null, "google_reviews");
    assert.deepEqual(noSettings, { state: "low_evidence", sourceLabel: "Source: Google Reviews" });
  });

  it("hides a missing sentiment instead of printing null%, and drops unsafe links", () => {
    const ready = presentBrandReviewPulse(
      model(["a", "b", "c"], { overall_sentiment_pct: null, confidence_label: " ", source_href: "javascript:alert(1)" }),
      settings,
      "vantage_forum",
    );
    assert.equal(ready.state, "ai");
    if (ready.state !== "ai") return;
    assert.equal(ready.sentimentPct, null);
    assert.equal(ready.confidenceLabel, null);
    assert.equal(ready.sourceHref, null);
  });
});

describe("brand performance", () => {
  it("labels who stands behind the numbers and drops impossible values", () => {
    const entered = presentBrandPerformance({
      on_time_pct: "92",
      completed_projects: 14,
      ongoing_projects: null,
      verification_state: "operator_entered",
    });
    assert.deepEqual(entered, {
      onTimePct: 92,
      completedProjects: 14,
      ongoingProjects: null,
      provenance: "operator_entered",
      provenanceLabel: "Recorded by the Tatva team, not independently verified",
    });
    const verified = presentBrandPerformance({ on_time_pct: "140", verification_state: "verified" });
    assert.equal(verified?.onTimePct, null);
    assert.equal(verified?.provenanceLabel, "Verified by the Tatva team");
    assert.equal(presentBrandPerformance({ verification_state: "self_declared" })?.provenance, "self_declared");
    assert.equal(presentBrandPerformance({ verification_state: "anything" })?.provenance, "self_declared");
    assert.equal(presentBrandPerformance(null), null);
  });
});

describe("brand strengths", () => {
  it("carry whether operations typed them", () => {
    assert.equal(presentBrandStrength({ id: "1", title: "Joinery", operator_entered: true }).operatorEntered, true);
    assert.equal(presentBrandStrength({ id: "1", title: "Joinery" }).operatorEntered, false);
  });
});

describe("dates", () => {
  it("are formatted in India time and tolerate bad input", () => {
    assert.equal(formatIndianDate("2026-12-06T10:00:00Z"), "6 Dec 2026");
    assert.equal(formatIndianDate("2026-12-31T19:00:00Z"), "1 Jan 2027");
    assert.equal(formatIndianDate("nope"), null);
    assert.equal(formatIndianDate(null), null);
  });
});
