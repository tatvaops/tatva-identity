import { formatCount, formatCountLine } from "@/lib/domain/count-line";
import type { HireSearchResult } from "@/lib/hire/search";
import {
  cityOf,
  hirePageTitle,
  hirePath,
  hireSlug,
  midSentence,
  namesPeople,
  pluraliseRole,
  tradeMentions,
  type HireIndex,
  type HirePerson,
  type HireTrade,
} from "@/lib/hire/taxonomy";

/**
 * Wording for the /hire pages, kept pure so it can be tested. Every number is
 * passed in from the records on the page; nothing here estimates or rounds up.
 */

/* ------------------------------------------------------------------ counts */

/**
 * "12 live passports list a trade and a city." Null when the count is unknown
 * (a failed read) or zero, so a page never prints "0" as a fact. `atLeast`
 * marks a count from a scan that stopped before the end of the directory.
 */
export function hireIndexCountLine(
  livePeople: number | null | undefined,
  options: Readonly<{ atLeast?: boolean }> = {},
): string | null {
  const line = formatCountLine(livePeople, { one: "live passport", other: "live passports" });
  if (!line) return null;
  if (options.atLeast) return `At least ${line} list a trade and a city.`;
  return `${line} ${Math.trunc(livePeople ?? 0) === 1 ? "lists" : "list"} a trade and a city.`;
}

/** "8 live passports" for a directory card, or null when unknown, cut short or zero. */
export function hireDirectoryCountLine(count: number | null | undefined): string | null {
  return formatCountLine(count, { one: "live passport", other: "live passports" });
}

/**
 * Tone of a fact chip. Verify green is only for a completed check (a verified
 * identity); availability is brand; sample records are the dashed demo chip.
 */
export type HireFactTone = "neutral" | "brand" | "verified" | "demo";
export type HireFact = Readonly<{ key: string; label: string; tone: HireFactTone }>;

export type HireFactCounts = Readonly<{
  professionals: number;
  gigWorkers: number;
  demo: number;
  identityVerified: number;
  openToWork: number;
}>;

/** Chips under a trade and city page's title. Only facts with a count above zero are listed. */
export function hireLandingFacts(counts: HireFactCounts): HireFact[] {
  const live = Math.max(0, counts.professionals) + Math.max(0, counts.gigWorkers);
  const facts: HireFact[] = [];
  const add = (key: string, label: string | null, tone: HireFactTone) => {
    if (label) facts.push({ key, label, tone });
  };
  add("professionals", formatCountLine(counts.professionals, "professional"), "neutral");
  add("gig-workers", formatCountLine(counts.gigWorkers, "gig worker"), "neutral");
  const open = Math.min(Math.max(0, counts.openToWork), live);
  add("open", open > 0 ? `${formatCount(open)} open to work` : null, "brand");
  add(
    "verified",
    formatCountLine(Math.min(Math.max(0, counts.identityVerified), live), {
      one: "verified identity",
      other: "verified identities",
    }),
    "verified",
  );
  const samples = formatCountLine(counts.demo, { one: "sample record", other: "sample records" });
  add("demo", samples ? `${samples}, not counted` : null, "demo");
  return facts;
}

/* ------------------------------------------------------------------ invites */

/**
 * Who a trade's people are, mid-sentence: "welders", "HSE officers" for role
 * nouns; "Structural welding specialists", "Revit specialists" otherwise (a
 * skill keeps its own spelling). Null without a trade.
 */
export function hireAudience(trade: Pick<HireTrade, "label" | "kind"> | null | undefined): string | null {
  const label = trade?.label.trim();
  if (!trade || !label) return null;
  // A role label that already ends in "s" names a field ("Project controls", "Interiors"), not a person.
  if (trade.kind === "role" && namesPeople(label) && !/s$/i.test(label)) return midSentence(pluraliseRole(label));
  return `${label} specialists`;
}

/** Last word of a typed trade that reads as a person: "welder", "electricians", "foreman", "farmhand". */
const AGENT_NOUN = /(?:er|or|ian|ist|man|smith|wright|hand)s?$/;

/**
 * Who a /hire search is looking for, for the action band: the audience of the
 * trade that answered exactly, else the typed words when they plainly name a
 * person ("boilermaker" -> "boilermakers"). Anything else ("weld", "mason
 * work") gives null and the band speaks generally. Wording only: it never
 * suggests that anyone lists the trade.
 */
export function hireSearchAudience(result: Pick<HireSearchResult, "trades" | "tradeLabel"> | null | undefined): string | null {
  if (!result) return null;
  const exact = result.trades.find((match) => match.exact);
  if (exact) return hireAudience(exact.trade);
  const label = result.tradeLabel?.trim();
  if (!label || !namesPeople(label)) return null;
  const last = label.toLowerCase().split(/[\s-]+/).pop() ?? "";
  return AGENT_NOUN.test(last) ? midSentence(pluraliseRole(label)) : null;
}

/** Heading of the action band: "Need welders in Pune?", "Hiring in Pune?", or a general question. */
export function hireActionsHeading(audience: string | null, city: string | null): string {
  if (audience && city) return `Need ${audience} in ${city}?`;
  if (audience) return `Need ${audience}?`;
  if (city) return `Hiring in ${city}?`;
  return "Not finding the right person?";
}

export { hireInviteLine, hireInviteMessage, whatsappShareHref } from "@/lib/hire/invite";

/* ------------------------------------------------------------------ the signed-in member */

export type HireMemberListing =
  | Readonly<{ state: "listed"; pages: ReadonlyArray<Readonly<{ href: string; title: string }>> }>
  /** `missing` names what keeps the passport off these pages; empty when it is not in the public directories at all. */
  | Readonly<{ state: "not-listed"; missing: ReadonlyArray<"trade" | "city"> }>
  /** Signed in, but no passport has been started. */
  | Readonly<{ state: "no-passport" }>
  | Readonly<{ state: "unknown" }>;

/**
 * Whether the signed-in member's own passport is on /hire, judged from the
 * same public scan the page uses (so privacy settings apply exactly as a
 * visitor sees them). When the scan failed or was cut short and the member is
 * not in it, the answer is "unknown", never "not listed".
 */
export function hireMemberListing(
  input: Readonly<{
    profileId: string | null | undefined;
    people: readonly HirePerson[];
    index: HireIndex;
    catalogueSkills?: readonly string[];
    complete: boolean;
  }>,
): HireMemberListing {
  if (!input.profileId) return { state: "unknown" };
  const person = input.people.find((item) => item.profile.id === input.profileId);
  if (!person) return input.complete ? { state: "not-listed", missing: [] } : { state: "unknown" };
  const catalogue = new Set((input.catalogueSkills ?? []).map((name) => hireSlug(name)).filter(Boolean));
  const mentions = tradeMentions(person, catalogue);
  const city = cityOf(person);
  const missing: Array<"trade" | "city"> = [];
  if (mentions.length === 0) missing.push("trade");
  if (!city) missing.push("city");
  if (!city || missing.length > 0) return { state: "not-listed", missing };
  const tradeBySlug = new Map(input.index.trades.map((trade) => [trade.slug, trade]));
  const cityLabel = input.index.cities.find((item) => item.slug === city.slug) ?? city;
  return {
    state: "listed",
    pages: mentions.slice(0, 4).map((mention) => ({
      href: hirePath(mention.slug, city.slug),
      title: hirePageTitle(tradeBySlug.get(mention.slug) ?? mention, cityLabel),
    })),
  };
}

/** What a member who is not listed needs to add, as one clause. */
export function hireMissingLine(missing: ReadonlyArray<"trade" | "city">): string {
  const trade = missing.includes("trade");
  const city = missing.includes("city");
  if (trade && city) return "Add a trade (a title, preferred role or skill) and a city that everyone can see.";
  if (trade) return "Add a trade: a professional title, a preferred role or a skill.";
  if (city) return "Add a city and let everyone see it.";
  return "Only public passports with a name, a trade and a city are listed here.";
}

/* ------------------------------------------------------------------ icons */

/** A small, decorative mark for a trade tile. Picked from the label's words; the default is plain. */
export type HireTradeIcon =
  | "weld"
  | "electrical"
  | "plumbing"
  | "hvac"
  | "carpentry"
  | "painting"
  | "masonry"
  | "interiors"
  | "design"
  | "safety"
  | "engineering"
  | "supervision"
  | "general";

const ICON_RULES: ReadonlyArray<readonly [RegExp, HireTradeIcon]> = [
  [/weld|fabricat|blacksmith/, "weld"],
  [/electric|wiring|wireman|lineman|solar/, "electrical"],
  [/plumb|pipe|sanitar|drainage/, "plumbing"],
  [/hvac|air[\s-]?condition|cooling|ventilat|refrigerat/, "hvac"],
  [/carpent|joiner|wood|furniture|modular/, "carpentry"],
  [/paint|polish|putty|coating/, "painting"],
  [/mason|brick|tiling|tiler|\btile|stone|granite|marble|plaster|concrete|civil|shuttering|bar[\s-]?bend|steel[\s-]?fix|rebar/, "masonry"],
  [/interior|ceiling|gypsum|glaz|facade|glass/, "interiors"],
  [/architect|design|draft|autocad|revit|\bcad\b|\bbim\b/, "design"],
  [/\bhse\b|safety|security|fire/, "safety"],
  [/engineer|technician|mechanic|survey|machin/, "engineering"],
  [/supervis|foreman|manager|management|control|planning|planner|coordinat|lead\b|director|contractor/, "supervision"],
];

export function tradeIconKey(label: string): HireTradeIcon {
  const text = label.toLowerCase();
  for (const [pattern, icon] of ICON_RULES) if (pattern.test(text)) return icon;
  return "general";
}
