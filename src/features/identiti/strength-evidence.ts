/**
 * Pure wording rules for claims on brand pages that nobody has independently
 * checked: the "strengths" rows and the operator note. Kept free of React so
 * the rules can be unit tested.
 */

export type StrengthClaim = {
  metric_label: string | null;
  /** True when TatvaOps operations typed it in, rather than the brand. */
  operatorEntered: boolean;
};

export type StrengthEvidence = {
  /** The supporting line, or null when the row has none. */
  claim: string | null;
  /** Who stands behind the strength. Never "verified": no strength row is independently checked. */
  source: string;
  /**
   * True when `claim` is a platform fact (the verified review count) rather
   * than the brand's or operator's own words. It must then be shown as its own
   * sentence, never joined to the source as if the source had said it.
   */
  platformFact: boolean;
};

/**
 * One line for a strength row: who stands behind the strength first, then the
 * supporting line. A typed metric is attributed to its source with a colon; a
 * platform fact follows as a separate sentence.
 */
export function strengthEvidenceLine(evidence: StrengthEvidence): string {
  if (!evidence.claim) return `${evidence.source}.`;
  if (evidence.platformFact) return `Strength ${lowerFirst(evidence.source)}. ${withStop(evidence.claim)}`;
  return `${evidence.source}: ${evidence.claim}`;
}

function lowerFirst(text: string) {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function withStop(text: string) {
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

/**
 * A strength's metric line is free text. When it talks about reviews, the
 * typed number is discarded and the line is rebuilt from the brand's verified
 * review count (the same number the Trust evidence card uses), so the two can
 * never disagree. Anything else is shown as typed, with its source beside it.
 */
export function strengthEvidence(item: StrengthClaim, verifiedReviewCount: number | null | undefined): StrengthEvidence {
  const source = item.operatorEntered
    ? "Recorded by TatvaOps operations, not independently verified"
    : "Self-declared by the brand";
  const label = item.metric_label?.trim() ?? "";
  if (!label) return { claim: null, source, platformFact: false };
  if (/\breviews?\b/i.test(label)) {
    const count = Number.isFinite(verifiedReviewCount) ? Math.max(0, Math.floor(verifiedReviewCount as number)) : 0;
    return {
      claim: count > 0 ? `${count.toLocaleString("en-IN")} verified ${count === 1 ? "review" : "reviews"} on file` : "No verified reviews on file yet",
      source,
      platformFact: true,
    };
  }
  return { claim: label, source, platformFact: false };
}

/**
 * Seed placeholder notes that are still on demonstration records: one is an
 * internal remark ("Stored demonstration summary. Public profile will hide
 * this...") and the other calls itself an AI pulse under a label that says no
 * AI wrote it. Neither is a note operations wrote for readers, so the section
 * is not shown for them.
 */
export function isPlaceholderOperatorNote(summary: string | null | undefined): boolean {
  return /^\s*(stored demonstration summary|demonstration ai pulse)\b/i.test(summary ?? "");
}

/**
 * Footnote under a note typed by operations. Some notes mention AI (a seeded
 * one describes itself as an "AI pulse"). The footnote never claims to know
 * what the note says about itself: when AI is mentioned in any sense it only
 * states that the mention is part of the typed text.
 */
export function operatorNoteFootnote(summary: string, writtenOn: string | null | undefined): string {
  const when = writtenOn ? ` on ${writtenOn}` : "";
  const lead = `Typed in by TatvaOps operations${when}.`;
  return /\bAI\b|\bartificial intelligence\b|\bmodel[- ]generated\b/i.test(summary)
    ? `${lead} Any mention of AI is part of the typed text: no AI model wrote or summarised this note, and it is not a customer review.`
    : `${lead} No AI model wrote or summarised it, and it is not a customer review.`;
}
