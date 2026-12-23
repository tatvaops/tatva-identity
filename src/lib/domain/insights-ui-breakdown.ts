import { PASSPORT_OPTIONAL_ITEMS, type PassportComponent } from "@/lib/domain/passport-strength";

export type PassportBreakdown = {
  verified: number;
  added: number;
  missing: number;
  total: number;
  /** The first section still incomplete, in the passport's own order. */
  nextStep: PassportComponent | null;
};

/**
 * Count, by status, the passport sections that count toward progress. Like passportProgress it leaves
 * out the optional sections (education, references) and reads `complete` first: a section that is not
 * complete is missing, even with a check on it (a verified identity with no photo). So the total and
 * the missing count match the progress card. Counts only; no weighting or scoring.
 */
export function passportBreakdown(components: PassportComponent[]): PassportBreakdown {
  const scored = components.filter((item) => !PASSPORT_OPTIONAL_ITEMS.has(item.id));
  let verified = 0;
  let added = 0;
  let missing = 0;
  for (const item of scored) {
    if (!item.complete) missing += 1;
    else if (item.status === "verified") verified += 1;
    else added += 1;
  }
  return {
    verified,
    added,
    missing,
    total: scored.length,
    nextStep: scored.find((item) => !item.complete) ?? null,
  };
}

/** One sentence for screen readers describing the breakdown bar. */
export function describeBreakdown(breakdown: PassportBreakdown) {
  if (breakdown.total === 0) return "No passport sections to show.";
  const plural = (count: number) => (count === 1 ? "section" : "sections");
  return `${breakdown.verified} of ${breakdown.total} ${plural(breakdown.total)} verified, ${breakdown.added} added without verification, ${breakdown.missing} missing.`;
}
