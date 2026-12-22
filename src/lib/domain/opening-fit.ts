/**
 * Compares a signed-in passport with a job or gig using names the records
 * already store. Overlap is a shared label, never a score or a ranking claim.
 *
 * The word rules here (trade stems, broad words, place names) are shared by
 * the "For you" ranking and by job alerts, so a Carpenter passport and a
 * Carpenter alert agree on which openings name their work.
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
  "contractor",
  "helper",
  "labour",
]);

/* ----------------------------------------------------------------- stems */

/**
 * Endings that turn one trade word into another: a Carpenter does Carpentry,
 * an Electrician does Electrical work, a Plumber does Plumbing. The first
 * ending that leaves at least four letters is cut. Nothing else is guessed.
 */
export const STEM_SUFFIXES: readonly string[] = [
  "ians",
  "ian",
  "ions",
  "ion",
  "ings",
  "ing",
  "eries",
  "ery",
  "ries",
  "ry",
  "ers",
  "er",
  "ors",
  "or",
  "ists",
  "ist",
  "als",
  "al",
  "s",
];

const MIN_STEM = 4;

/**
 * Trade words the endings cannot reach ("tiling" and "tiler" are both tile
 * work), and words whose ending is not a trade ending ("plaster" is not
 * "plast" + er). Keys are whole words; a plural with a final "s" is read
 * through its singular. A Map, so "constructor" is never a key.
 */
export const STEM_ALIASES: ReadonlyMap<string, string> = new Map([
  ["tiling", "tile"],
  ["tiler", "tile"],
  ["piping", "pipe"],
  ["wiring", "wire"],
  ["wireman", "wire"],
  ["wiremen", "wire"],
  ["glazing", "glaze"],
  ["glazier", "glaze"],
  ["framing", "frame"],
  ["fencing", "fence"],
  ["paving", "pave"],
  ["paver", "pave"],
  ["fixer", "fix"],
  ["fixing", "fix"],
  ["plaster", "plaster"],
  ["master", "master"],
  ["shutter", "shutter"],
  ["interior", "interior"],
  ["exterior", "exterior"],
]);

/** The alias for a word or for its plural, if it has one. */
export function stemAliasOf(word: string): string | undefined {
  const direct = STEM_ALIASES.get(word);
  if (direct !== undefined) return direct;
  if (word.length > 1 && word.endsWith("s") && !word.endsWith("ss")) return STEM_ALIASES.get(word.slice(0, -1));
  return undefined;
}

/**
 * The trade stem of one word: "carpenter" and "carpentry" give "carpent",
 * "electrician" and "electrical" give "electric", "plumber" and "plumbing"
 * give "plumb", "tiler" and "tiling" give "tile". Short words, and words
 * ending in "ss" ("glass"), keep every letter.
 */
export function stemWord(word: string): string {
  const lower = word.toLowerCase();
  const alias = stemAliasOf(lower);
  if (alias !== undefined) return alias;
  for (const suffix of STEM_SUFFIXES) {
    if (lower.length - suffix.length < MIN_STEM || !lower.endsWith(suffix)) continue;
    if (suffix === "s" && lower.endsWith("ss")) break;
    const stem = lower.slice(0, -suffix.length);
    return STEM_ALIASES.get(stem) ?? stem;
  }
  return lower;
}

/* ---------------------------------------------------------------- labels */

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

/** Words of a normalised label that carry meaning: three letters or more, and not a filler word. */
export function labelTokens(normalized: string): string[] {
  return normalized.split(" ").filter((token) => token.length >= 3 && !STOP.has(token));
}

function tokensOf(value: string): string[] {
  return labelTokens(normalizeLabel(value));
}

/** Stems of the broad words, so "engineers", "helpers" and "labourer" are broad too. */
const GENERIC_STEMS: ReadonlySet<string> = new Set([...GENERIC].map(stemWord));

/** A word too broad to count as a shared skill on its own ("engineer", "supervisors", "helpers"). */
export function isGenericToken(token: string): boolean {
  if (GENERIC.has(token)) return true;
  if (token.endsWith("s") && GENERIC.has(token.slice(0, -1))) return true;
  return GENERIC_STEMS.has(stemWord(token));
}

/** Two words name the same thing: equal, the same trade stem, or a short form of five letters or more. */
export function tokenMatches(left: string, right: string): boolean {
  if (left === right) return true;
  if (stemWord(left) === stemWord(right)) return true;
  const [shorter, longer] = left.length <= right.length ? [left, right] : [right, left];
  return shorter.length >= 5 && longer.startsWith(shorter);
}

/** Every needed word is matched by one of the words on offer. */
export function tokensCovered(need: readonly string[], have: readonly string[]): boolean {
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
  const distinctive = (tokens: string[]) => tokens.filter((token) => !isGenericToken(token));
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

/* ---------------------------------------------------------------- places */

/** Renamed cities: the old name is the same place. A Map, so "constructor" is never an alias. */
export const CITY_ALIASES: ReadonlyMap<string, string> = new Map([
  ["bangalore", "bengaluru"],
  ["bombay", "mumbai"],
  ["madras", "chennai"],
  ["calcutta", "kolkata"],
  ["gurgaon", "gurugram"],
  ["poona", "pune"],
  ["baroda", "vadodara"],
  ["mysore", "mysuru"],
  ["mangalore", "mangaluru"],
  ["trivandrum", "thiruvananthapuram"],
  ["cochin", "kochi"],
  ["pondicherry", "puducherry"],
  ["vizag", "visakhapatnam"],
  ["belgaum", "belagavi"],
  ["hubli", "hubballi"],
  ["calicut", "kozhikode"],
  ["benares", "varanasi"],
  ["banaras", "varanasi"],
  ["allahabad", "prayagraj"],
  ["gauhati", "guwahati"],
  ["simla", "shimla"],
]);

/** A word that makes a different city of the name after it: Navi Mumbai is not Mumbai. */
export const CITY_PREFIX_WORDS: ReadonlySet<string> = new Set(["navi", "greater"]);

/** The words of a place name, with a renamed city read as its current name. */
export function placeTokens(value: string | null | undefined): string[] {
  return normalizeLabel(value ?? "")
    .split(" ")
    .filter(Boolean)
    .map((token) => CITY_ALIASES.get(token) ?? token);
}

/** `inner` appears as whole consecutive words in `outer`, and not as the tail of a different city. */
export function containsPlaceRun(outer: readonly string[], inner: readonly string[]): boolean {
  if (inner.length === 0) return false;
  for (let start = 0; start + inner.length <= outer.length; start += 1) {
    if (!inner.every((token, offset) => outer[start + offset] === token)) continue;
    if (start > 0 && CITY_PREFIX_WORDS.has(outer[start - 1])) continue;
    return true;
  }
  return false;
}

/**
 * Two places name the same city or area. "Pune" and "Skyline Towers, Pune,
 * Maharashtra" do, and so do "Bangalore" and "Bengaluru". "Mumbai" and
 * "Navi Mumbai" do not, and neither do "Pune" and "Punesomething".
 */
export function samePlace(left: string | null | undefined, right: string | null | undefined): boolean {
  const a = placeTokens(left);
  const b = placeTokens(right);
  if (a.length === 0 || b.length === 0) return false;
  if (a.join(" ") === b.join(" ")) return true;
  return containsPlaceRun(a, b) || containsPlaceRun(b, a);
}

/* ------------------------------------------------------------ comparison */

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
