import { PROFESSIONAL_TITLES } from "@/lib/domain/professional-titles";
import { isOpenToWork } from "@/lib/domain/availability";
import { isDemoRecordId } from "@/lib/domain/demo";
import { isGigOccupation } from "@/lib/domain/identiti-routes";
import { applyProfilePrivacy, publicViewer } from "@/lib/domain/visibility";
import type { ProfessionalTitle, PublicProfile } from "@/lib/types/identity";

/**
 * Hiring landing pages (/hire/<trade>/<city>): pure taxonomy and matching.
 *
 * Nothing here is an invented list. A trade exists only because
 *   - a public passport carries one of the occupation-naming professional
 *     titles from PROFESSIONAL_TITLES, or
 *   - a member states it as a preferred role (and made availability public), or
 *   - a member lists it as a skill (skills catalogue or Skill Passport fact).
 * A city exists only because a member gave it and made location public.
 * Counts are people, never estimates, and demonstration records are counted
 * apart from live ones.
 *
 * profiles.classification is deliberately not a trade source: the column is
 * check-constrained to workforce arrangements (regular_employee,
 * contract_labor, gig_spot_worker, vendor_gang_member,
 * vendor_subcontractor_gang), which say how someone is engaged, not what they do.
 */

/** Fewer live results than this is thin content and must not be indexed. */
export const HIRE_MIN_INDEXABLE = 3;

/** Most rows one people section renders, and so the most each contributes to structured data. */
export const HIRE_SECTION_LIMIT = 48;

export const HIRE_SLUG_MAX = 60;

/**
 * Professional titles that name an occupation. The rest of PROFESSIONAL_TITLES
 * (white collar, blue collar, skilled trade, gig worker, freelancer, service
 * professional) describe how someone works, not what they do, so they are not
 * trades anyone searches a city for.
 */
export const ROLE_TITLE_IDS: readonly ProfessionalTitle[] = [
  "contractor",
  "technician",
  "supervisor",
  "engineer",
  "architect",
  "designer",
];

export type HireTradeKind = "role" | "skill";

export type HireTrade = {
  slug: string;
  label: string;
  kind: HireTradeKind;
  /**
   * True when a catalogue skill or a professional title constant names the
   * trade. False when only member-written text does: such a page is shown but
   * never indexed or listed in the sitemap, because nobody has reviewed the text.
   */
  curated: boolean;
};
export type HireCity = { slug: string; label: string };

/** A passport as a signed-out visitor may see it, plus the skill names it lists. */
export type HirePerson = { profile: PublicProfile; skills: string[] };

export type HireCombo = { tradeSlug: string; citySlug: string; real: number; demo: number };

export type HireIndex = {
  trades: HireTrade[];
  cities: HireCity[];
  /** Every trade and city pair with at least one public member. */
  combos: HireCombo[];
};

/** URL-safe slug: ASCII letters and digits joined by single hyphens. Empty when nothing usable remains. */
export function hireSlug(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, HIRE_SLUG_MAX)
    .replace(/-+$/g, "");
}

/** Whether a URL segment has the exact shape hireSlug produces (so lookups never see odd input). */
export function isHireSlug(value: string | null | undefined): value is string {
  return typeof value === "string" && value.length <= HIRE_SLUG_MAX && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

/**
 * Member-written text (a preferred role, a city) becomes a page title, so only
 * short plain labels pass: no links, handles, phone numbers or sentences.
 */
export function cleanHireLabel(value: string | null | undefined, maxLength = 40): string | null {
  if (!value) return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length < 2 || text.length > maxLength) return null;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} &/+.'()-]*$/u.test(text)) return null;
  // More than three digits in total, however they are spaced, reads as a phone number or a code.
  if ((text.match(/\d/g) ?? []).length > 3) return null;
  if (/https?|www\.|\.com|\.in\b/i.test(text)) return null;
  if (text.split(" ").length > 5) return null;
  if (!/\p{L}{2,}/u.test(text)) return null;
  return text;
}

/** Endings of labels that name an activity or a field ("Carpentry", "Brickwork", "Fabrication"), not a person. */
const ACTIVITY_ENDING = /(?:ing|try|nry|ery|work|tion|ance|ment)$/;

/**
 * Whether a role label reads as a person noun, so "3 electricians" is a
 * sentence. Activities and combined labels ("Electrical / Plumbing") are not.
 */
export function namesPeople(label: string): boolean {
  const text = label.trim().toLowerCase();
  if (!text || text.includes("/")) return false;
  const head = splitTrailingBracket(text)[0];
  return head.length > 0 && !/[()]/.test(head) && !ACTIVITY_ENDING.test(head);
}

/** "Site supervisor (Civil)" -> ["Site supervisor", " (Civil)"]. No trailing bracket: [text, ""]. */
function splitTrailingBracket(text: string): [string, string] {
  const open = text.lastIndexOf("(");
  if (open <= 0 || !text.endsWith(")")) return [text, ""];
  const head = text.slice(0, open).trimEnd();
  return head ? [head, text.slice(head.length)] : [text, ""];
}

/**
 * "Electrician" -> "Electricians". Labels that already read as plural, name an
 * activity or combine several roles are left alone; a trailing bracket keeps
 * its place ("Site supervisor (Civil)" -> "Site supervisors (Civil)").
 */
export function pluraliseRole(label: string): string {
  const text = label.trim();
  if (!text) return text;
  const [head, bracket] = splitTrailingBracket(text);
  if (bracket) return `${pluraliseRole(head)}${bracket}`;
  if (!namesPeople(text)) return text;
  const lower = text.toLowerCase();
  if (lower.endsWith("s")) return text;
  if (/(?:^|[\s-])(?:fore|crafts|trades|drafts|lines|work)man$/.test(lower)) return `${text.slice(0, -2)}en`;
  if (/(?:x|z|ch|sh)$/.test(lower)) return `${text}es`;
  if (/[^aeiou]y$/.test(lower)) return `${text.slice(0, -1)}ies`;
  return `${text}s`;
}

/**
 * Lower-case the first letter for use mid-sentence, keeping acronyms ("HSE
 * officers") intact. For role nouns only: skill names are often proper nouns
 * ("Revit", "AutoCAD") and keep their spelling.
 */
export function midSentence(label: string): string {
  if (label.length < 2) return label.toLowerCase();
  const second = label[1];
  if (second !== second.toLowerCase() || second === second.toUpperCase()) return label;
  return label[0].toLowerCase() + label.slice(1);
}

/** Heading form of a trade: role trades name people ("Electricians"), skill trades keep the skill name. */
export function tradeHeading(trade: Pick<HireTrade, "label" | "kind">): string {
  return trade.kind === "role" ? pluraliseRole(trade.label) : trade.label;
}

export function hirePageTitle(trade: Pick<HireTrade, "label" | "kind">, city: Pick<HireCity, "label">): string {
  return `${tradeHeading(trade)} in ${city.label}`;
}

export function hirePath(tradeSlug: string, citySlug: string): string {
  return `/hire/${tradeSlug}/${citySlug}`;
}

/** Field-level privacy first: location, availability and preferred roles survive only when public. */
export function toHirePerson(profile: PublicProfile, skills: readonly string[] = []): HirePerson {
  return { profile: applyProfilePrivacy(profile, publicViewer()), skills: [...skills] };
}

type TradeSource = "catalogue" | "title" | "stated";
type TradeMention = Pick<HireTrade, "slug" | "label" | "kind"> & { source: TradeSource };

/**
 * Which mention names a trade when several share a slug: catalogue skill, then
 * title constant, then a stated role, then a stated skill. Fixed, so the kind
 * of a trade never depends on the order people were read in.
 */
function mentionRank(mention: Pick<TradeMention, "kind" | "source">): number {
  if (mention.source === "catalogue") return 0;
  if (mention.source === "title") return 1;
  return mention.kind === "role" ? 2 : 3;
}

/** Every trade one person counts towards, one entry per slug. */
export function tradeMentions(person: HirePerson, catalogueSkills: ReadonlySet<string> = new Set()): TradeMention[] {
  const out = new Map<string, TradeMention>();
  const add = (raw: string | null | undefined, kind: HireTradeKind, source: TradeSource) => {
    const label = cleanHireLabel(raw);
    const slug = hireSlug(label);
    if (!label || slug.length < 2 || out.has(slug)) return;
    out.set(slug, { slug, label, kind, source });
  };
  // Strongest naming source first, so one person resolves a slug the way the merged index does.
  const isCatalogue = (skill: string) => catalogueSkills.has(hireSlug(skill));
  for (const skill of person.skills) if (isCatalogue(skill)) add(skill, "skill", "catalogue");
  const title = person.profile.professionalTitle;
  if (title && ROLE_TITLE_IDS.includes(title)) {
    add(PROFESSIONAL_TITLES.find((item) => item.id === title)?.label, "role", "title");
  }
  for (const role of person.profile.preferredRoles) add(role, "role", "stated");
  for (const skill of person.skills) if (!isCatalogue(skill)) add(skill, "skill", "stated");
  return [...out.values()];
}

/**
 * A city as written on a record. "Bengaluru, Karnataka" names Bengaluru, so
 * only the part before the first comma is read. Null when no plain Latin-script
 * label remains: a slug is ASCII, and nothing here transliterates.
 */
export function hireCity(value: string | null | undefined): HireCity | null {
  const label = cleanHireLabel(value?.split(/[,，]/)[0]);
  const slug = hireSlug(label);
  return label && slug.length >= 2 ? { slug, label } : null;
}

export function cityOf(person: HirePerson): HireCity | null {
  return hireCity(person.profile.city);
}

/**
 * Slug prefix the network seed gives demonstration organisations. The shared
 * isDemoRecordId check recognises the seed's id shape too; the prefix is kept
 * as a second signal so a seed row with an unexpected id is still labelled.
 */
const DEMO_ORGANISATION_SLUG_PREFIX = "demo-net-";

/** Whether an organisation is a demonstration record, by id shape or by the seed's slug prefix. */
export function isHireDemoOrganisation(org: { id: string; slug: string }): boolean {
  return isDemoRecordId(org.id) || org.slug.toLowerCase().startsWith(DEMO_ORGANISATION_SLUG_PREFIX);
}

/** Most used spelling wins; ties go to the alphabetically first. All-lower-case text gets word capitals. */
function pickLabel(variants: Map<string, number>): string {
  const [best] = [...variants.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const label = best?.[0] ?? "";
  if (label !== label.toLowerCase()) return label;
  return label.replace(/(^|[\s-])(\p{L})/gu, (_, gap: string, letter: string) => gap + letter.toUpperCase());
}

/**
 * Merge every person's trades and city into the taxonomy. Where spellings
 * differ, a catalogue skill or title constant names the trade; member-written
 * text only names it when no constant does.
 */
export function buildHireIndex(people: readonly HirePerson[], catalogueSkillNames: readonly string[] = []): HireIndex {
  const catalogue = new Set(catalogueSkillNames.map((name) => hireSlug(name)).filter(Boolean));
  const trades = new Map<string, { kind: HireTradeKind; source: TradeSource; rank: number; variants: Map<string, number> }>();
  const cities = new Map<string, Map<string, number>>();
  const combos = new Map<string, HireCombo>();
  const seen = new Set<string>();

  for (const person of people) {
    if (seen.has(person.profile.id)) continue;
    seen.add(person.profile.id);
    const city = cityOf(person);
    if (!city) continue;
    const mentions = tradeMentions(person, catalogue);
    if (mentions.length === 0) continue;
    const cityVariants = cities.get(city.slug) ?? new Map<string, number>();
    cityVariants.set(city.label, (cityVariants.get(city.label) ?? 0) + 1);
    cities.set(city.slug, cityVariants);
    const demo = isDemoRecordId(person.profile.id);
    for (const mention of mentions) {
      const entry = trades.get(mention.slug);
      const rank = mentionRank(mention);
      if (!entry) {
        trades.set(mention.slug, { kind: mention.kind, source: mention.source, rank, variants: new Map([[mention.label, 1]]) });
      } else if (rank < entry.rank) {
        entry.kind = mention.kind;
        entry.source = mention.source;
        entry.rank = rank;
        entry.variants = new Map([[mention.label, 1]]);
      } else if (rank === entry.rank) {
        entry.variants.set(mention.label, (entry.variants.get(mention.label) ?? 0) + 1);
      }
      const key = `${mention.slug}/${city.slug}`;
      const combo = combos.get(key) ?? { tradeSlug: mention.slug, citySlug: city.slug, real: 0, demo: 0 };
      if (demo) combo.demo += 1;
      else combo.real += 1;
      combos.set(key, combo);
    }
  }

  return {
    trades: [...trades.entries()]
      .map(([slug, entry]) => ({ slug, label: pickLabel(entry.variants), kind: entry.kind, curated: entry.source !== "stated" }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    cities: [...cities.entries()]
      .map(([slug, variants]) => ({ slug, label: pickLabel(variants) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    combos: [...combos.values()].sort(
      (a, b) => a.tradeSlug.localeCompare(b.tradeSlug) || a.citySlug.localeCompare(b.citySlug),
    ),
  };
}

export function findTrade(index: HireIndex, slug: string): HireTrade | null {
  return isHireSlug(slug) ? index.trades.find((trade) => trade.slug === slug) ?? null : null;
}

export function findCity(index: HireIndex, slug: string): HireCity | null {
  return isHireSlug(slug) ? index.cities.find((city) => city.slug === slug) ?? null : null;
}

export function findCombo(index: HireIndex, tradeSlug: string, citySlug: string): HireCombo | null {
  return index.combos.find((combo) => combo.tradeSlug === tradeSlug && combo.citySlug === citySlug) ?? null;
}

export type HireMatches = {
  professionals: HirePerson[];
  gigWorkers: HirePerson[];
  demoProfessionals: HirePerson[];
  demoGigWorkers: HirePerson[];
  /** Matched people (live and demonstration) who name the trade as a title or preferred role. */
  viaRole: number;
  /** Matched people (live and demonstration) who name the trade as a skill. */
  viaSkill: number;
};

/** People for one trade and city, live records apart from demonstration ones, each list A to Z. */
export function matchHirePeople(
  people: readonly HirePerson[],
  tradeSlug: string,
  citySlug: string,
  catalogueSkillNames: readonly string[] = [],
): HireMatches {
  const catalogue = new Set(catalogueSkillNames.map((name) => hireSlug(name)).filter(Boolean));
  const out: HireMatches = { professionals: [], gigWorkers: [], demoProfessionals: [], demoGigWorkers: [], viaRole: 0, viaSkill: 0 };
  const seen = new Set<string>();
  for (const person of people) {
    if (seen.has(person.profile.id)) continue;
    if (cityOf(person)?.slug !== citySlug) continue;
    const mention = tradeMentions(person, catalogue).find((item) => item.slug === tradeSlug);
    if (!mention) continue;
    seen.add(person.profile.id);
    if (mention.kind === "role") out.viaRole += 1;
    else out.viaSkill += 1;
    const gig = isGigOccupation(person.profile.occupationMode);
    if (isDemoRecordId(person.profile.id)) (gig ? out.demoGigWorkers : out.demoProfessionals).push(person);
    else (gig ? out.gigWorkers : out.professionals).push(person);
  }
  const byName = (a: HirePerson, b: HirePerson) =>
    a.profile.fullName.localeCompare(b.profile.fullName) || a.profile.id.localeCompare(b.profile.id);
  out.professionals.sort(byName);
  out.gigWorkers.sort(byName);
  out.demoProfessionals.sort(byName);
  out.demoGigWorkers.sort(byName);
  return out;
}

/** Thin-content rule: index only when at least HIRE_MIN_INDEXABLE live people are listed. */
export function hirePageIndexable(realCount: number): boolean {
  return Number.isFinite(realCount) && realCount >= HIRE_MIN_INDEXABLE;
}

/**
 * Whether one trade and city page may be indexed: enough live people, a trade
 * named by a catalogue skill or title constant (never by member text alone),
 * and a complete read behind the count.
 */
export function hirePairIndexable(trade: Pick<HireTrade, "curated">, realCount: number, complete = true): boolean {
  return complete && trade.curated && hirePageIndexable(realCount);
}

/** The live people a page actually renders, in page order: what structured data may list. */
export function hireListedPeople(matches: Pick<HireMatches, "professionals" | "gigWorkers">, limit = HIRE_SECTION_LIMIT): HirePerson[] {
  return [...matches.professionals.slice(0, limit), ...matches.gigWorkers.slice(0, limit)];
}

/**
 * True when the people on a page do not all name the trade the way its kind
 * suggests (a skill page reached through a preferred role, or the reverse), or
 * when a role label is not a person noun. Copy then says "names X as a title,
 * preferred role or skill" instead of claiming one of them.
 */
export function hireNeutralWording(trade: Pick<HireTrade, "label" | "kind">, via: { viaRole?: number; viaSkill?: number } = {}): boolean {
  if (trade.kind === "skill") return (via.viaRole ?? 0) > 0;
  return (via.viaSkill ?? 0) > 0 || !namesPeople(trade.label);
}

/** One sentence saying why a passport is on the page, true for every record listed. */
export function hireListingRule(
  trade: Pick<HireTrade, "label" | "kind">,
  city: Pick<HireCity, "label">,
  via: { viaRole?: number; viaSkill?: number } = {},
): string {
  if (hireNeutralWording(trade, via)) {
    return `A passport is listed here when its professional title, a stated preferred role or a listed skill is ${trade.label}, and its public city is ${city.label}. Roles and skills are self-declared unless a passport shows otherwise.`;
  }
  return trade.kind === "role"
    ? `A passport is listed here when its professional title or a stated preferred role is ${trade.label}, and its public city is ${city.label}.`
    : `A passport is listed here when it lists ${trade.label} as a skill and its public city is ${city.label}. Skills are self-declared unless a passport shows otherwise.`;
}

export type HireGroup = {
  trade: HireTrade;
  /** Live people across the listed cities (each person has one city). */
  total: number;
  cities: Array<{ city: HireCity; count: number }>;
};

/**
 * Trades with their cities, for the /hire index. "live" lists pairs with at
 * least one live member and counts live members only; "demo" lists pairs that
 * hold demonstration records and nothing else.
 */
export function groupHireIndex(index: HireIndex, mode: "live" | "demo"): HireGroup[] {
  const cityBySlug = new Map(index.cities.map((city) => [city.slug, city]));
  const groups: HireGroup[] = [];
  for (const trade of index.trades) {
    const cities: HireGroup["cities"] = [];
    for (const combo of index.combos) {
      if (combo.tradeSlug !== trade.slug) continue;
      const city = cityBySlug.get(combo.citySlug);
      if (!city) continue;
      if (mode === "live" && combo.real > 0) cities.push({ city, count: combo.real });
      if (mode === "demo" && combo.real === 0 && combo.demo > 0) cities.push({ city, count: combo.demo });
    }
    if (cities.length === 0) continue;
    cities.sort((a, b) => b.count - a.count || a.city.label.localeCompare(b.city.label));
    groups.push({ trade, total: cities.reduce((sum, item) => sum + item.count, 0), cities });
  }
  return groups.sort((a, b) => b.total - a.total || a.trade.label.localeCompare(b.trade.label));
}

export type HireDemoPair = {
  trade: HireTrade;
  city: HireCity;
  /** Demonstration records whose main trade and city this is. */
  count: number;
};

/** The trade that stands for one person: a title or stated role before any skill. */
function primaryMention(mentions: readonly TradeMention[]): TradeMention | null {
  return (
    mentions.find((item) => item.source === "title") ??
    mentions.find((item) => item.kind === "role") ??
    mentions[0] ??
    null
  );
}

/**
 * Demonstration pairs for the /hire index, one per demonstration record: the
 * record's main trade (professional title, else its first stated role, else
 * its first skill) in its city. A record's other roles and skills still have
 * pages, but are not repeated here as if they were separate trades. Only pairs
 * with no live member are returned; a pair with one is in the live list.
 */
export function listDemoHirePairs(
  people: readonly HirePerson[],
  index: HireIndex,
  catalogueSkillNames: readonly string[] = [],
): HireDemoPair[] {
  const catalogue = new Set(catalogueSkillNames.map((name) => hireSlug(name)).filter(Boolean));
  const tradeBySlug = new Map(index.trades.map((trade) => [trade.slug, trade]));
  const cityBySlug = new Map(index.cities.map((city) => [city.slug, city]));
  const demoOnly = new Set(
    index.combos.filter((combo) => combo.real === 0 && combo.demo > 0).map((combo) => `${combo.tradeSlug}/${combo.citySlug}`),
  );
  const pairs = new Map<string, HireDemoPair>();
  const seen = new Set<string>();
  for (const person of people) {
    if (seen.has(person.profile.id) || !isDemoRecordId(person.profile.id)) continue;
    seen.add(person.profile.id);
    const citySlug = cityOf(person)?.slug;
    if (!citySlug) continue;
    const mention = primaryMention(
      tradeMentions(person, catalogue).filter((item) => demoOnly.has(`${item.slug}/${citySlug}`)),
    );
    const trade = mention ? tradeBySlug.get(mention.slug) : undefined;
    const city = cityBySlug.get(citySlug);
    if (!trade || !city) continue;
    const key = `${trade.slug}/${city.slug}`;
    const pair = pairs.get(key);
    if (pair) pair.count += 1;
    else pairs.set(key, { trade, city, count: 1 });
  }
  return [...pairs.values()].sort(
    (a, b) => tradeHeading(a.trade).localeCompare(tradeHeading(b.trade)) || a.city.label.localeCompare(b.city.label),
  );
}

export type HireSkillLink = readonly [profileId: string, skillName: string, source: "catalogue" | "stated"];

/**
 * Skill names per profile, plus the names that are catalogue skills. A
 * profile_skills row links a profile to a catalogue row, so its name is a
 * catalogue name by definition; a Skill Passport fact is member-written text.
 * Extra catalogue names (the skills directory read) are merged in.
 */
export function splitSkillLinks(
  links: readonly HireSkillLink[],
  extraCatalogueNames: readonly string[] = [],
): { skillsByProfile: Map<string, string[]>; catalogueSkills: string[] } {
  const skillsByProfile = new Map<string, string[]>();
  const catalogue = new Map<string, string>();
  for (const name of extraCatalogueNames) {
    const slug = hireSlug(name);
    if (slug && !catalogue.has(slug)) catalogue.set(slug, name);
  }
  for (const [profileId, name, source] of links) {
    const list = skillsByProfile.get(profileId) ?? [];
    list.push(name);
    skillsByProfile.set(profileId, list);
    const slug = hireSlug(name);
    if (source === "catalogue" && slug && !catalogue.has(slug)) catalogue.set(slug, name);
  }
  return { skillsByProfile, catalogueSkills: [...catalogue.values()] };
}

export type HireRelatedLink = { href: string; label: string; real: number; demoOnly: boolean };

function relatedSort(a: HireRelatedLink, b: HireRelatedLink) {
  return b.real - a.real || a.label.localeCompare(b.label);
}

/**
 * Other cities for the same trade and other trades in the same city. Only pairs
 * that exist are linked. There is no distance data, so "other", never "nearby".
 */
export function relatedHireLinks(
  index: HireIndex,
  tradeSlug: string,
  citySlug: string,
  limit = 8,
): { cities: HireRelatedLink[]; trades: HireRelatedLink[] } {
  const cityBySlug = new Map(index.cities.map((city) => [city.slug, city]));
  const tradeBySlug = new Map(index.trades.map((trade) => [trade.slug, trade]));
  const cities: HireRelatedLink[] = [];
  const trades: HireRelatedLink[] = [];
  for (const combo of index.combos) {
    if (combo.real + combo.demo === 0) continue;
    const link = { href: hirePath(combo.tradeSlug, combo.citySlug), real: combo.real, demoOnly: combo.real === 0 };
    if (combo.tradeSlug === tradeSlug && combo.citySlug !== citySlug) {
      const city = cityBySlug.get(combo.citySlug);
      if (city) cities.push({ ...link, label: city.label });
    } else if (combo.citySlug === citySlug && combo.tradeSlug !== tradeSlug) {
      const trade = tradeBySlug.get(combo.tradeSlug);
      if (trade) trades.push({ ...link, label: tradeHeading(trade) });
    }
  }
  return { cities: cities.sort(relatedSort).slice(0, limit), trades: trades.sort(relatedSort).slice(0, limit) };
}

function countNoun(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

export type HireIntroInput = {
  trade: Pick<HireTrade, "label" | "kind">;
  city: Pick<HireCity, "label">;
  professionals: number;
  gigWorkers: number;
  /** Demonstration records shown on the page; never part of the live count. */
  demo: number;
  /** Live people listed whose identity is verified. */
  identityVerified?: number;
  /** Live people listed who publicly say they are open to work. */
  openToWork?: number;
  /** People listed who name the trade as a title or preferred role. */
  viaRole?: number;
  /** People listed who name the trade as a skill. */
  viaSkill?: number;
};

/**
 * The first sentence of the intro: how many live people the page lists, worded
 * for the trade. The page masthead shows it on its own; buildHireIntro starts with it.
 */
export function hireIntroLead(
  input: Pick<HireIntroInput, "trade" | "city" | "professionals" | "gigWorkers" | "viaRole" | "viaSkill">,
): string {
  const live = input.professionals + input.gigWorkers;
  const cityName = input.city.label;
  if (live === 0) {
    const asPeople = input.trade.kind === "role" && namesPeople(input.trade.label);
    return asPeople
      ? `No live passport is listed for ${midSentence(tradeHeading(input.trade))} in ${cityName} yet.`
      : `No live passport lists ${input.trade.label} in ${cityName} yet.`;
  }
  if (hireNeutralWording(input.trade, input)) {
    return `${countNoun(live, "member", "members")} on IDENTITI ${live === 1 ? "names" : "name"} ${input.trade.label} as a title, preferred role or skill and ${live === 1 ? "gives" : "give"} ${cityName} as their city.`;
  }
  if (input.trade.kind === "role") {
    const noun = midSentence(live === 1 ? input.trade.label : pluraliseRole(input.trade.label));
    return `${live} ${noun} on IDENTITI ${live === 1 ? "gives" : "give"} ${cityName} as their city.`;
  }
  return `${countNoun(live, "member", "members")} on IDENTITI ${live === 1 ? "lists" : "list"} ${input.trade.label} as a skill and ${live === 1 ? "gives" : "give"} ${cityName} as their city.`;
}

/** One paragraph made only of counts taken from the records on the page. */
export function buildHireIntro(input: HireIntroInput): string {
  const live = input.professionals + input.gigWorkers;
  const sentences: string[] = [hireIntroLead(input)];
  if (live > 0) {
    const parts = [
      input.professionals > 0 ? countNoun(input.professionals, "professional", "professionals") : null,
      input.gigWorkers > 0 ? countNoun(input.gigWorkers, "gig worker", "gig workers") : null,
    ].filter(Boolean);
    if (parts.length === 2) sentences.push(`That is ${parts.join(" and ")}.`);
    else if (live > 1) sentences.push(`All ${live} are ${input.professionals > 0 ? "professionals" : "gig workers"}.`);
    const verified = Math.min(input.identityVerified ?? 0, live);
    const open = Math.min(input.openToWork ?? 0, live);
    if (verified > 0) sentences.push(`${verified} of ${live} ${verified === 1 ? "has" : "have"} a verified identity.`);
    if (open > 0) sentences.push(`${open} of ${live} publicly ${open === 1 ? "says they are" : "say they are"} open to work.`);
  }
  if (input.demo > 0) {
    sentences.push(
      `${countNoun(input.demo, "demonstration record is", "demonstration records are")} shown separately and ${input.demo === 1 ? "is" : "are"} not counted.`,
    );
  }
  sentences.push("Only public passports are counted.");
  return sentences.join(" ");
}

/** Counts the intro quotes, taken from the live people listed. */
export function hireIntroCounts(matches: HireMatches) {
  const live = [...matches.professionals, ...matches.gigWorkers];
  return {
    professionals: matches.professionals.length,
    gigWorkers: matches.gigWorkers.length,
    demo: matches.demoProfessionals.length + matches.demoGigWorkers.length,
    identityVerified: live.filter((person) => person.profile.identityVerified).length,
    // applyProfilePrivacy already reset availability to "not_looking" when it is not public.
    openToWork: live.filter((person) => isOpenToWork(person.profile.availabilityStatus)).length,
    viaRole: matches.viaRole,
    viaSkill: matches.viaSkill,
  };
}

/** Sitemap paths: the index plus every pair that may be indexed (enough live people, curated trade). */
export function hireSitemapPaths(index: HireIndex): string[] {
  const tradeBySlug = new Map(index.trades.map((trade) => [trade.slug, trade]));
  const pairs = index.combos
    .filter((combo) => {
      const trade = tradeBySlug.get(combo.tradeSlug);
      return Boolean(trade) && hirePairIndexable(trade!, combo.real);
    })
    .map((combo) => hirePath(combo.tradeSlug, combo.citySlug));
  return pairs.length > 0 ? ["/hire", ...pairs] : [];
}

/** Live people across every listed pair's trade-independent view: distinct people with a trade and a public city. */
export function countLivePeople(people: readonly HirePerson[], catalogueSkillNames: readonly string[] = []): number {
  const catalogue = new Set(catalogueSkillNames.map((name) => hireSlug(name)).filter(Boolean));
  const ids = new Set<string>();
  for (const person of people) {
    if (isDemoRecordId(person.profile.id) || !cityOf(person)) continue;
    if (tradeMentions(person, catalogue).length > 0) ids.add(person.profile.id);
  }
  return ids.size;
}

export type HireCityCount = { city: HireCity; count: number };

/**
 * Cities with live members on the /hire index: distinct live people who give
 * the city and name at least one trade. A person with three trades counts once,
 * so these never add up the per-trade numbers. Most first, then A to Z.
 */
export function liveHireCities(
  people: readonly HirePerson[],
  index: HireIndex,
  catalogueSkillNames: readonly string[] = [],
): HireCityCount[] {
  const catalogue = new Set(catalogueSkillNames.map((name) => hireSlug(name)).filter(Boolean));
  const cityBySlug = new Map(index.cities.map((city) => [city.slug, city]));
  const idsByCity = new Map<string, Set<string>>();
  for (const person of people) {
    if (isDemoRecordId(person.profile.id)) continue;
    const city = cityOf(person);
    if (!city || !cityBySlug.has(city.slug)) continue;
    if (tradeMentions(person, catalogue).length === 0) continue;
    const ids = idsByCity.get(city.slug) ?? new Set<string>();
    ids.add(person.profile.id);
    idsByCity.set(city.slug, ids);
  }
  const out: HireCityCount[] = [];
  for (const [slug, ids] of idsByCity) {
    const city = cityBySlug.get(slug);
    if (city) out.push({ city, count: ids.size });
  }
  return out.sort((a, b) => b.count - a.count || a.city.label.localeCompare(b.city.label));
}

/**
 * Curated trades (a catalogue skill or a professional title, so a reviewed
 * name) that no live member lists in any city yet, A to Z by heading. The
 * /hire index offers them for browsing without a number; anything a live
 * member lists is in groupHireIndex(index, "live") instead.
 */
export function curatedTradesWithoutLive(index: HireIndex): HireTrade[] {
  const live = new Set(index.combos.filter((combo) => combo.real > 0).map((combo) => combo.tradeSlug));
  return index.trades
    .filter((trade) => trade.curated && !live.has(trade.slug))
    .sort((a, b) => tradeHeading(a).localeCompare(tradeHeading(b)));
}
