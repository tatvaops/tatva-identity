/**
 * Pure presentation rules for the evidence shown on brand pages. Loaders in
 * src/lib/data/identiti.ts apply them on the server so text that must not be
 * shown (a model summary below its evidence threshold) never reaches the
 * browser.
 */

import { aiReviewSourceLabel, type AiReviewSource } from "@/lib/domain/ai-review";

export type ReviewRatingRow = { organisation_id: string; rating: number | string | null };

export type BrandReviewStats = { averageRating: number | null; reviewCount: number };

/**
 * Star rating and review count derived from the reviews table. Every row there
 * was written through the verified-reviewer gate (can_review_organisation), so
 * the count is the number of verified reviews. No reviews means no rating.
 */
export function summariseBrandReviews(rows: readonly ReviewRatingRow[]): Map<string, BrandReviewStats> {
  const totals = new Map<string, { sum: number; count: number }>();
  for (const row of rows) {
    if (row.rating == null || row.rating === "") continue;
    const rating = Number(row.rating);
    if (!row.organisation_id || !Number.isFinite(rating) || rating < 0 || rating > 5) continue;
    const current = totals.get(row.organisation_id) ?? { sum: 0, count: 0 };
    current.sum += rating;
    current.count += 1;
    totals.set(row.organisation_id, current);
  }
  const stats = new Map<string, BrandReviewStats>();
  for (const [organisationId, { sum, count }] of totals) {
    stats.set(organisationId, { averageRating: Math.round((sum / count) * 10) / 10, reviewCount: count });
  }
  return stats;
}

export const NO_REVIEW_STATS: BrandReviewStats = { averageRating: null, reviewCount: 0 };

export type AiReviewSettingsRow = {
  ai_review_source?: string | null;
  ai_review_enabled?: boolean | null;
  minimum_source_count?: number | string | null;
  manual_review_required?: boolean | null;
};

export type AiReviewRow = {
  origin?: string | null;
  source_kind?: string | null;
  summary?: string | null;
  source_refs?: string[] | null;
  source_href?: string | null;
  overall_sentiment_pct?: number | string | null;
  confidence_label?: string | null;
  generated_at?: string | null;
};

/**
 * What a brand page may show in its review block. Only a model-generated
 * summary with enough linked source records is presented as AI; text typed by
 * an operator is an operator note and is labelled as such, with no source
 * count, sentiment or confidence.
 */
export type BrandReviewPulse =
  | { state: "ai"; sourceLabel: string; summary: string; sourceCount: number; sourceHref: string | null; sentimentPct: number | null; confidenceLabel: string | null; generatedAt: string | null }
  | { state: "operator_note"; sourceLabel: string; summary: string; writtenOn: string | null }
  /** "unavailable" means the read failed, which is not the same as too few sources. */
  | { state: "disabled" | "low_evidence" | "unavailable"; sourceLabel: string };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "6 Dec 2026" in India time, computed on the server so the page renders the same everywhere. */
export function formatIndianDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const time = Date.parse(value);
  if (Number.isNaN(time)) return null;
  const ist = new Date(time + 330 * 60_000);
  return `${ist.getUTCDate()} ${MONTHS[ist.getUTCMonth()]} ${ist.getUTCFullYear()}`;
}

function asSource(value: unknown, fallback: AiReviewSource): AiReviewSource {
  return value === "google_reviews" || value === "vantage_forum" ? value : fallback;
}

function safeHref(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const href = value.trim();
  if (/^\/[^/\\]/.test(href)) return href;
  if (href.startsWith("https://")) {
    try {
      return new URL(href).toString();
    } catch {
      return null;
    }
  }
  return null;
}

export function presentBrandReviewPulse(
  row: AiReviewRow | null,
  settings: AiReviewSettingsRow | null,
  fallbackSource: AiReviewSource,
): BrandReviewPulse {
  const source = asSource(settings?.ai_review_source, fallbackSource);
  const sourceLabel = aiReviewSourceLabel(source);
  const summary = typeof row?.summary === "string" ? row.summary.trim() : "";
  const origin = row?.origin === "model" ? "model" : "operator";

  if (row && summary && origin === "operator") {
    return { state: "operator_note", sourceLabel: "TatvaOps operations", summary, writtenOn: formatIndianDate(row.generated_at) };
  }
  if (!settings || settings.ai_review_enabled === false) {
    return { state: settings ? "disabled" : "low_evidence", sourceLabel };
  }
  if (!row || !summary || settings.manual_review_required) return { state: "low_evidence", sourceLabel };

  const refs = new Set((row.source_refs ?? []).map((ref) => ref.trim()).filter(Boolean));
  const minimum = Math.max(1, Number(settings.minimum_source_count ?? 5) || 5);
  if (asSource(row.source_kind, source) !== source || refs.size < minimum) {
    return { state: "low_evidence", sourceLabel };
  }
  const sentiment = row.overall_sentiment_pct == null ? null : Number(row.overall_sentiment_pct);
  return {
    state: "ai",
    sourceLabel,
    summary,
    sourceCount: refs.size,
    sourceHref: safeHref(row.source_href),
    sentimentPct: sentiment != null && Number.isFinite(sentiment) && sentiment >= 0 && sentiment <= 100 ? Math.round(sentiment) : null,
    confidenceLabel: typeof row.confidence_label === "string" && row.confidence_label.trim() ? row.confidence_label.trim() : null,
    generatedAt: row.generated_at ?? null,
  };
}

export type PerformanceRow = {
  on_time_pct?: number | string | null;
  quality_rating?: number | string | null;
  completed_projects?: number | string | null;
  ongoing_projects?: number | string | null;
  verification_state?: string | null;
};

export type BrandPerformance = {
  onTimePct: number | null;
  qualityRating: number | null;
  completedProjects: number | null;
  ongoingProjects: number | null;
  /** Who stands behind the numbers. Only "verified" figures may feed trust evidence. */
  provenance: "verified" | "operator_entered" | "self_declared";
  provenanceLabel: string;
};

function bounded(value: unknown, min: number, max: number): number | null {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= min && number <= max ? number : null;
}

const PERFORMANCE_PROVENANCE_LABELS: Record<BrandPerformance["provenance"], string> = {
  verified: "Verified by TatvaOps",
  operator_entered: "Recorded by TatvaOps operations, not independently verified",
  self_declared: "Self-declared by the brand",
};

function performanceProvenance(state: string | null | undefined): BrandPerformance["provenance"] {
  if (state === "verified" || state === "operator_entered") return state;
  return "self_declared";
}

export function presentBrandPerformance(row: PerformanceRow | null): BrandPerformance | null {
  if (!row) return null;
  const provenance = performanceProvenance(row.verification_state);
  const completed = bounded(row.completed_projects, 0, 1_000_000);
  const ongoing = bounded(row.ongoing_projects, 0, 1_000_000);
  return {
    onTimePct: bounded(row.on_time_pct, 0, 100),
    qualityRating: bounded(row.quality_rating, 0, 5),
    completedProjects: completed == null ? null : Math.round(completed),
    ongoingProjects: ongoing == null ? null : Math.round(ongoing),
    provenance,
    provenanceLabel: PERFORMANCE_PROVENANCE_LABELS[provenance],
  };
}

export type BrandStrength = {
  id: string;
  title: string;
  metric_label: string | null;
  body: string | null;
  /** True when TatvaOps operations typed it in, rather than the brand. */
  operatorEntered: boolean;
};

export function presentBrandStrength(row: {
  id: string;
  title: string;
  metric_label?: string | null;
  body?: string | null;
  operator_entered?: boolean | null;
}): BrandStrength {
  return {
    id: row.id,
    title: row.title,
    metric_label: row.metric_label ?? null,
    body: row.body ?? null,
    operatorEntered: Boolean(row.operator_entered),
  };
}
