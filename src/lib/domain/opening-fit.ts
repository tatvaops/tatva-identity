/**
 * Compares a signed-in passport with a job or gig using names the records
 * already store. Overlap is a shared label, never a score or a ranking claim.
 */

const STOP = new Set(["and", "the", "for", "with", "from", "job", "role", "open", "any"]);

/** Tokens that are too broad to count as a shared skill on their own. */
const GENERIC = new Set([
  "manager",
  "engineer",
  "designer",
  "supervisor",
  "coordinator",
  "consultant",
  "specialist",
  "assistant",
  "technician",
  "officer",
  "executive",
  "intern",
  "lead",
  "head",
  "professional",
  "worker",
  "staff",
  "supervision",
]);

export type OpeningComparison = {
  signedIn: boolean;
  hasProfile: boolean;
  skillsKnown: boolean;
  viewerSkillCount: number;
  listingLabelCount: number;
  sharedLabels: string[];
  sameCity: boolean;
};

export function normalizeLabel(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function tokensOf(value: string): string[] {
  return normalizeLabel(value)
    .split(" ")
    .filter((token) => token.length >= 3 && !STOP.has(token));
}

function tokenMatches(left: string, right: string): boolean {
  if (left === right) return true;
  const [shorter, longer] = left.length <= right.length ? [left, right] : [right, left];
  return shorter.length >= 5 && longer.startsWith(shorter);
}

function tokensCovered(need: string[], have: string[]): boolean {
  return need.every((token) => have.some((other) => tokenMatches(token, other)));
}

/** True when two skill or trade labels name the same thing, including a shorter form. */
export function labelsOverlap(left: string, right: string): boolean {
  const a = normalizeLabel(left);
  const b = normalizeLabel(right);
  if (!a || !b) return false;
  if (a === b) return true;
  const leftTokens = tokensOf(left);
  const rightTokens = tokensOf(right);
  if (leftTokens.length === 0 || rightTokens.length === 0) return false;
  const distinctive = (tokens: string[]) => tokens.filter((token) => !GENERIC.has(token));
  const sharedDistinctive = distinctive(leftTokens).some((token) =>
    distinctive(rightTokens).some((other) => tokenMatches(token, other)),
  );
  if (!sharedDistinctive) return false;
  if (leftTokens.length === rightTokens.length) {
    return tokensCovered(leftTokens, rightTokens) || tokensCovered(rightTokens, leftTokens);
  }
  const [shorter, longer] = leftTokens.length < rightTokens.length ? [leftTokens, rightTokens] : [rightTokens, leftTokens];
  return tokensCovered(shorter, longer);
}

/** Listing labels that overlap at least one viewer label, in listing order. */
export function sharedLabels(viewerLabels: string[], listingLabels: string[]): string[] {
  const seen = new Set<string>();
  const matched: string[] = [];
  for (const listing of listingLabels) {
    const key = normalizeLabel(listing);
    if (!key || seen.has(key)) continue;
    if (!viewerLabels.some((viewer) => labelsOverlap(viewer, listing))) continue;
    seen.add(key);
    matched.push(listing.trim());
  }
  return matched;
}

export function samePlace(left: string | null | undefined, right: string | null | undefined): boolean {
  const a = normalizeLabel(left ?? "");
  const b = normalizeLabel(right ?? "");
  if (!a || !b) return false;
  if (a === b) return true;
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  return longer.startsWith(`${shorter} `) || longer.endsWith(` ${shorter}`);
}

export function compareOpening(input: {
  signedIn: boolean;
  hasProfile: boolean;
  skillsKnown: boolean;
  viewerSkills: string[];
  viewerCity: string | null;
  listingLabels: string[];
  listingPlace: string | null;
}): OpeningComparison {
  const skills = input.skillsKnown ? input.viewerSkills.map((skill) => skill.trim()).filter(Boolean).slice(0, 80) : [];
  const listing = input.listingLabels.map((label) => label.trim()).filter(Boolean);
  return {
    signedIn: input.signedIn,
    hasProfile: input.hasProfile,
    skillsKnown: input.skillsKnown,
    viewerSkillCount: skills.length,
    listingLabelCount: listing.length,
    sharedLabels: input.signedIn && input.hasProfile && input.skillsKnown ? sharedLabels(skills, listing) : [],
    sameCity: input.signedIn && input.hasProfile ? samePlace(input.viewerCity, input.listingPlace) : false,
  };
}

function joinLabels(labels: string[]): string {
  const shown = labels.slice(0, 6);
  const extra = labels.length - shown.length;
  const text = shown.join(", ");
  return extra > 0 ? `${text}, and ${extra} more` : text;
}

export function openingComparisonCopy(
  comparison: OpeningComparison,
  noun: "role" | "gig",
): { sentences: string[]; action: { href: string; label: string } | null } {
  if (!comparison.signedIn) return { sentences: [], action: null };
  if (!comparison.hasProfile) {
    return {
      sentences: [`Finish your passport before skills can be compared with this ${noun}.`],
      action: { href: "/onboarding", label: "Finish your passport" },
    };
  }
  if (!comparison.skillsKnown) {
    return {
      sentences: [`Your skills could not be loaded, so this ${noun} is not compared with your passport.`],
      action: null,
    };
  }
  const sentences: string[] = [];
  let action: { href: string; label: string } | null = null;
  if (comparison.sharedLabels.length > 0) {
    sentences.push(`This ${noun} names skills from your passport: ${joinLabels(comparison.sharedLabels)}.`);
  }
  if (comparison.sameCity) {
    sentences.push(`Your passport city matches this ${noun}.`);
  }
  const listed = comparison.listingLabelCount > 0;
  const named = noun === "gig" ? "a trade" : "skills";
  if (comparison.viewerSkillCount === 0 && listed) {
    sentences.push(
      noun === "gig"
        ? "Add skills to your passport to see whether this gig's trade is one you already list."
        : "Add skills to your passport to see which of this role's skills you already list.",
    );
    action = { href: "/passport?section=skills", label: "Add skills" };
  } else if (comparison.viewerSkillCount > 0 && listed && comparison.sharedLabels.length === 0) {
    sentences.push(`None of the skills on your passport are named on this ${noun}.`);
  } else if (comparison.viewerSkillCount > 0 && !listed && !comparison.sameCity) {
    sentences.push(`This ${noun} does not list ${named}, so your passport skills cannot be compared.`);
  }
  return { sentences, action };
}

/** How many listings on this page name a skill from the passport. */
export function pageSkillOverlapSummary(overlapCounts: number[], noun: "role" | "gig"): string {
  const hits = overlapCounts.filter((count) => count > 0).length;
  const plural = noun === "role" ? "roles" : "gigs";
  if (hits === 0) return `None of the ${plural} on this page name a skill from your passport.`;
  if (hits === 1) return `1 ${noun} on this page names a skill from your passport.`;
  return `${hits} ${plural} on this page name a skill from your passport.`;
}

/** Stable order: listings that share more labels with the reference come first. */
export function orderBySharedLabels<T>(items: T[], reference: string[], labels: (item: T) => string[]): {
  items: T[];
  anyShared: boolean;
} {
  const decorated = items.map((item, index) => ({
    item,
    index,
    shared: sharedLabels(reference, labels(item)).length,
  }));
  decorated.sort((a, b) => b.shared - a.shared || a.index - b.index);
  return {
    items: decorated.map((row) => row.item),
    anyShared: decorated.some((row) => row.shared > 0),
  };
}
