export const REQUIREMENT_OPTIONS = [
  { id: "premium_interiors", label: "Premium interiors" },
  { id: "full_home_renovation", label: "Full-home renovation" },
  { id: "villa_construction", label: "Villa construction" },
  { id: "budget_interiors", label: "Budget interiors" },
  { id: "commercial_interiors", label: "Commercial interiors" },
  { id: "solar_installation", label: "Solar installation" },
] as const;

export type RequirementId = (typeof REQUIREMENT_OPTIONS)[number]["id"];

/**
 * How one fact a brand published sits against a requirement. "unknown" means the
 * brand has not published that fact: it is never a match, and pages show it as a
 * neutral "Not published" instead of guessing.
 */
export type FitLevel = "strong" | "good" | "clarify" | "unknown";

/** The words a page prints for each level. */
export const FIT_LEVEL_LABELS: Record<FitLevel, string> = {
  strong: "Strong match",
  good: "Good match",
  clarify: "Clarify",
  unknown: "Not published",
};

export type RequirementFitInput = {
  designCapability: boolean;
  executionCapability: boolean;
  typicalMinInr: number | null;
  typicalMaxInr: number | null;
  serviceAreas: string[];
  servingRegions: string | null;
  deliverySlots: number | null;
  capabilityChips: string[];
  projectTypes: string[];
};

export type FitCard = {
  id: string;
  label: string;
  level: FitLevel;
  reason: string;
};

export type RequirementFit = {
  requirement: RequirementId;
  /** Average of the published facts only; "unknown" when nothing is published. */
  overall: FitLevel;
  cards: FitCard[];
  relevantProjectTypes: string[];
  /** Reasons of the cards that need a question before hiring. */
  clarify: string[];
};

/** The cards a brand page shows beside the requirement picker. */
export const REQUIREMENT_CARD_IDS = ["design", "complexity", "budget"] as const;

/**
 * Below this many published facts every card would only say "Not published", so
 * the module is left out of the page.
 */
export const MIN_PUBLISHED_FACTS = 2;

const BUDGETS: Record<RequirementId, { min: number; max: number }> = {
  premium_interiors: { min: 1_500_000, max: 25_000_000 },
  full_home_renovation: { min: 800_000, max: 12_000_000 },
  villa_construction: { min: 8_000_000, max: 40_000_000 },
  budget_interiors: { min: 200_000, max: 1_800_000 },
  commercial_interiors: { min: 2_000_000, max: 30_000_000 },
  solar_installation: { min: 150_000, max: 4_000_000 },
};

const SCORES: Record<Exclude<FitLevel, "unknown">, number> = { strong: 2, good: 1, clarify: 0 };

/** Project types that point to large or structural work. */
const COMPLEX_WORK = /villa|renovation|turnkey|construction/i;

type Assessment = { level: FitLevel; reason: string };

function overlap(aMin: number, aMax: number, bMin: number, bMax: number) {
  return aMin <= bMax && bMin <= aMax;
}

function levelFrom(score: number): FitLevel {
  if (score >= 2) return "strong";
  if (score >= 1) return "good";
  return "clarify";
}

function knownAmount(value: number | null): number | null {
  return value != null && Number.isFinite(value) ? value : null;
}

/** "civil_works" -> "civil works", for use inside a sentence. */
function plainType(value: string) {
  return value.replace(/[_\s]+/g, " ").trim().toLowerCase();
}

function assessDesign(input: RequirementFitInput): Assessment {
  if (input.designCapability) return { level: "strong", reason: "Says it offers design" };
  const chip = input.capabilityChips.map((item) => item.trim()).find((item) => /design|interior/i.test(item));
  if (chip) return { level: "good", reason: `Lists “${chip}” among its capabilities` };
  return { level: "unknown", reason: "Ask whether design is in-house or partnered" };
}

function assessComplexity(input: RequirementFitInput): Assessment {
  if (input.executionCapability) return { level: "strong", reason: "Says it runs site execution" };
  const types = input.projectTypes.map((type) => type.trim()).filter(Boolean);
  const complex = types.find((type) => COMPLEX_WORK.test(type));
  if (complex) return { level: "good", reason: `Named on public ${plainType(complex)} projects` };
  // Public projects exist, but none of them is large or structural work.
  if (types.length > 0) return { level: "clarify", reason: "Ask who runs site execution" };
  return { level: "unknown", reason: "Ask who runs site execution" };
}

function assessBudget(requirement: RequirementId, input: RequirementFitInput): Assessment {
  let min = knownAmount(input.typicalMinInr);
  let max = knownAmount(input.typicalMaxInr);
  if (min == null && max == null) return { level: "unknown", reason: "Usual project value not published" };
  // A range typed the wrong way round still says which band the brand works in.
  if (min != null && max != null && min > max) [min, max] = [max, min];
  const band = BUDGETS[requirement];
  // One published end is still a published fact: the other end is left open.
  return overlap(min ?? 0, max ?? Number.POSITIVE_INFINITY, band.min, band.max)
    ? { level: "strong", reason: "Usual project value fits this kind of work" }
    : { level: "clarify", reason: "Usual project value sits outside this kind of work" };
}

function assessLocation(input: RequirementFitInput): Assessment {
  const areas = input.servingRegions?.trim() || input.serviceAreas.map((area) => area.trim()).filter(Boolean).join(", ");
  // The visitor's own city is not known here, so a published area is never more than a good match.
  if (areas) return { level: "good", reason: `Serves ${areas}` };
  return { level: "unknown", reason: "Service area not published" };
}

function assessCapacity(input: RequirementFitInput): Assessment {
  const slots = input.deliverySlots;
  if (slots == null || !Number.isFinite(slots)) return { level: "unknown", reason: "Ask about the current start date" };
  if (slots > 0) return { level: "strong", reason: `${slots} open delivery ${slots === 1 ? "slot" : "slots"}` };
  return { level: "clarify", reason: "No open delivery slots right now" };
}

/**
 * Fit of a brand for a requirement, worked out only from what the brand published
 * about itself and from the projects that name it. A fact the brand has not
 * published is "unknown", never a match.
 */
export function calculateRequirementFit(requirement: RequirementId, input: RequirementFitInput): RequirementFit {
  const assessments: { id: string; label: string; assessment: Assessment }[] = [
    { id: "design", label: "Design & finish", assessment: assessDesign(input) },
    { id: "complexity", label: "Project complexity", assessment: assessComplexity(input) },
    { id: "budget", label: "Budget alignment", assessment: assessBudget(requirement, input) },
    { id: "location", label: "Location availability", assessment: assessLocation(input) },
    { id: "capacity", label: "Delivery capacity", assessment: assessCapacity(input) },
  ];
  const cards: FitCard[] = assessments.map(({ id, label, assessment }) => ({ id, label, ...assessment }));

  const known = cards.flatMap((card) => (card.level === "unknown" ? [] : [SCORES[card.level]]));
  const overall: FitLevel =
    known.length === 0 ? "unknown" : levelFrom(Math.round(known.reduce((sum, n) => sum + n, 0) / known.length));
  const relevant = input.projectTypes.filter((type) => {
    if (requirement === "villa_construction") return /villa|construction/i.test(type);
    if (requirement.includes("interior")) return /interior|turnkey/i.test(type);
    if (requirement === "solar_installation") return /solar/i.test(type);
    return true;
  });

  return {
    requirement,
    overall,
    cards,
    relevantProjectTypes: relevant,
    clarify: cards.filter((card) => card.level === "clarify").map((card) => card.reason),
  };
}

/** The cards shown beside the requirement picker, in page order. */
export function requirementCards(fit: RequirementFit): FitCard[] {
  return REQUIREMENT_CARD_IDS.flatMap((id) => fit.cards.filter((card) => card.id === id));
}

/** How many of these cards rest on a fact the brand has published. */
export function publishedFactCount(cards: readonly FitCard[]): number {
  return cards.filter((card) => card.level !== "unknown").length;
}

/** True when enough is published for the fit module to say something. */
export function showRequirementFit(cards: readonly FitCard[], minimum = MIN_PUBLISHED_FACTS): boolean {
  return publishedFactCount(cards) >= minimum;
}
