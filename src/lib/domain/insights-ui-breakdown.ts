import type { PassportComponent } from "@/lib/domain/passport-strength";

export type PassportBreakdown = {
  verified: number;
  added: number;
  missing: number;
  total: number;
  /** The first item still missing, in the passport's own order. */
  nextStep: PassportComponent | null;
};

/** Count passport items by status. Counts only; no weighting or scoring. */
export function passportBreakdown(components: PassportComponent[]): PassportBreakdown {
  let verified = 0;
  let added = 0;
  let missing = 0;
  for (const item of components) {
    if (item.status === "verified") verified += 1;
    else if (item.status === "present") added += 1;
    else missing += 1;
  }
  return {
    verified,
    added,
    missing,
    total: components.length,
    // Not "not_provided": a verified item can still be incomplete (an identity check with no photo).
    nextStep: components.find((item) => !item.complete) ?? null,
  };
}

/** One sentence for screen readers describing the breakdown bar. */
export function describeBreakdown(breakdown: PassportBreakdown) {
  if (breakdown.total === 0) return "No passport items to show.";
  const plural = (count: number) => (count === 1 ? "item" : "items");
  return `${breakdown.verified} of ${breakdown.total} ${plural(breakdown.total)} verified, ${breakdown.added} added without verification, ${breakdown.missing} missing.`;
}
