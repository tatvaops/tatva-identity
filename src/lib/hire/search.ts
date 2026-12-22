import {
  cleanHireLabel,
  hireCity,
  hirePageTitle,
  hirePath,
  hireSlug,
  tradeHeading,
  type HireCity,
  type HireCombo,
  type HireIndex,
  type HireTrade,
} from "@/lib/hire/taxonomy";

/**
 * Search on /hire: a trade or skill and a city, typed by a visitor, matched
 * against what public passports actually list (the hire index).
 *
 * Nothing here adds supply. A result is a trade and city page that exists
 * because members list that trade and city; its number is a count of live
 * people taken from the index. Pages that hold only demonstration records are
 * returned apart (`samples`) so the page can label them, and "no live match"
 * is said plainly instead of being padded with something else.
 */

/** Longest text read from either field. */
export const HIRE_QUERY_MAX = 60;

/** Most rows of each kind a result lists. */
export const HIRE_RESULT_LIMIT = 8;

export type HireSearchParams = Readonly<{ trade?: unknown; city?: unknown }>;
export type HireSearchQuery = Readonly<{ trade: string; city: string }>;

/** First value of a URL parameter, control characters and runs of spaces collapsed, capped. "" when absent. */
export function readHireQueryParam(value: unknown): string {
  const first: unknown = Array.isArray(value) ? value[0] : value;
  if (typeof first !== "string") return "";
  return first
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, HIRE_QUERY_MAX)
    .trim();
}

export function parseHireSearch(params: HireSearchParams | null | undefined): HireSearchQuery {
  return { trade: readHireQueryParam(params?.trade), city: readHireQueryParam(params?.city) };
}

export function hasHireSearch(query: HireSearchQuery): boolean {
  return query.trade.length > 0 || query.city.length > 0;
}

/** /hire with a search, or plain /hire when both fields are empty. */
export function hireSearchHref(query: Readonly<{ trade?: string | null; city?: string | null }>): string {
  const params = new URLSearchParams();
  const trade = query.trade?.trim();
  const city = query.city?.trim();
  if (trade) params.set("trade", trade);
  if (city) params.set("city", city);
  const search = params.toString();
  return search ? `/hire?${search}` : "/hire";
}

/* ------------------------------------------------------------------ trades */

/**
 * Suffix rules for tradeStem, tried in order; the first that matches is the
 * only one applied. `min` is the shortest stem a rule may leave, so "floor"
 * is not cut to "flo" while "tiler" still becomes "til".
 */
const SUFFIX_RULES: ReadonlyArray<readonly [suffix: RegExp, replacement: string, min: number]> = [
  [/ician$/, "ic", 3],
  [/ication$/, "ic", 3],
  [/ical$/, "ic", 3],
  [/(?:ation|ition|ator)$/, "", 3],
  [/(?:ing|eer|ier|er|ist|ment|ure)$/, "", 3],
  [/(?:or|ion|ity|ry|al)$/, "", 4],
];

/**
 * A loose stem for one trade word, so the forms people type meet the forms
 * passports use: "welder", "welders" and "welding" all give "weld";
 * "electrician", "electrical" and "electricity" give "electric"; "carpenter"
 * and "carpentry" give "carpent". Plain letters and digits only.
 */
export function tradeStem(word: string): string {
  let stem = word.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (stem.length <= 3) return stem;
  if (stem.length > 4 && stem.endsWith("ies")) stem = `${stem.slice(0, -3)}y`;
  else if (/(?:ch|sh|ss|x|z)es$/.test(stem)) stem = stem.slice(0, -2);
  else if (stem.endsWith("s") && !/(?:ss|us|is)$/.test(stem)) stem = stem.slice(0, -1);
  for (const [suffix, replacement, min] of SUFFIX_RULES) {
    if (!suffix.test(stem)) continue;
    const next = stem.replace(suffix, replacement);
    if (next.length >= min) stem = next;
    break;
  }
  return stem.length > 3 && stem.endsWith("e") ? stem.slice(0, -1) : stem;
}

/** Words that say nothing about the trade ("need a welder urgently", "plumbing work"). */
const FILLER_WORDS = [
  "a",
  "an",
  "and",
  "or",
  "the",
  "of",
  "in",
  "for",
  "with",
  "at",
  "to",
  "near",
  "me",
  "need",
  "needed",
  "want",
  "wanted",
  "hire",
  "hiring",
  "required",
  "urgent",
  "urgently",
  "work",
  "worker",
  "job",
  "jobs",
];
const FILLER_STEMS: ReadonlySet<string> = new Set(FILLER_WORDS.map(tradeStem));

/** The distinct stems of a trade text, filler words left out. */
export function tradeStems(text: string): string[] {
  const stems = hireSlug(text)
    .split("-")
    .filter(Boolean)
    .map(tradeStem)
    .filter((stem) => stem.length > 0 && !FILLER_STEMS.has(stem));
  return [...new Set(stems)];
}

/** Equal stems, or one of four letters or more that starts the other ("struct" and "structur"). */
function stemsMeet(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 4 && long.startsWith(short);
}

function covers(needles: readonly string[], hay: readonly string[]): boolean {
  return needles.length > 0 && needles.every((needle) => hay.some((stem) => stemsMeet(needle, stem)));
}

/**
 * How a trade label answers the trade text. "exact" when every word of each is
 * in the other ("welder" and "Welders"); "partial" when one side's words are
 * all in the other ("welder" and "Structural welding"); otherwise null.
 */
export function tradeMatch(text: string, label: string): "exact" | "partial" | null {
  const asked = tradeStems(text);
  const named = tradeStems(label);
  if (asked.length === 0 || named.length === 0) return null;
  const askedCovered = covers(asked, named);
  const namedCovered = covers(named, asked);
  if (askedCovered && namedCovered) return "exact";
  return askedCovered || namedCovered ? "partial" : null;
}

export type HireTradeMatch = Readonly<{
  trade: HireTrade;
  exact: boolean;
  /** Live people who list the trade, across every city. */
  real: number;
}>;

/** Live people per trade: each person has one city, so the per-city counts add up without repeats. */
function liveByTrade(combos: readonly HireCombo[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const combo of combos) out.set(combo.tradeSlug, (out.get(combo.tradeSlug) ?? 0) + combo.real);
  return out;
}

/** Trades on public passports that answer the text: exact matches first, then by live people. */
export function matchHireTrades(index: HireIndex, text: string, limit = HIRE_RESULT_LIMIT): HireTradeMatch[] {
  const slug = hireSlug(text);
  if (!slug) return [];
  const live = liveByTrade(index.combos);
  const out: HireTradeMatch[] = [];
  for (const trade of index.trades) {
    const kind = trade.slug === slug ? "exact" : tradeMatch(text, trade.label);
    if (kind) out.push({ trade, exact: kind === "exact", real: live.get(trade.slug) ?? 0 });
  }
  out.sort(
    (a, b) =>
      Number(b.exact) - Number(a.exact) || b.real - a.real || tradeHeading(a.trade).localeCompare(tradeHeading(b.trade)),
  );
  return out.slice(0, limit);
}

/* ------------------------------------------------------------------ cities */

/**
 * Former and alternative names that people still type, by slug. Members write
 * either form on their passports, so both sides are compared in this form.
 */
const CITY_ALIASES: Readonly<Record<string, string>> = {
  allahabad: "prayagraj",
  banaras: "varanasi",
  bangalore: "bengaluru",
  belgaum: "belagavi",
  benares: "varanasi",
  bombay: "mumbai",
  calcutta: "kolkata",
  calicut: "kozhikode",
  cochin: "kochi",
  gurgaon: "gurugram",
  hubli: "hubballi",
  madras: "chennai",
  mangalore: "mangaluru",
  mysore: "mysuru",
  "new-delhi": "delhi",
  pondicherry: "puducherry",
  poona: "pune",
  simla: "shimla",
  trichy: "tiruchirappalli",
  trivandrum: "thiruvananthapuram",
  vishakhapatnam: "visakhapatnam",
  vizag: "visakhapatnam",
};

export function canonicalCitySlug(slug: string): string {
  return CITY_ALIASES[slug] ?? slug;
}

/** The slug of a typed city: the part before the first comma, digits (a PIN code) left out. */
function askedCitySlug(text: string): string {
  const head = text.split(/[,，]/)[0] ?? "";
  return hireCity(head)?.slug ?? hireSlug(head.replace(/\d+/g, " "));
}

/**
 * Cities members give that answer the text: the same city by name or former
 * name ("Bangalore" finds both "Bangalore" and "Bengaluru"), else cities whose
 * name starts with what was typed ("Hyd").
 */
export function matchHireCities(index: HireIndex, text: string, limit = 4): HireCity[] {
  const asked = askedCitySlug(text);
  if (asked.length < 2) return [];
  const canonical = canonicalCitySlug(asked);
  const same = index.cities.filter((city) => canonicalCitySlug(city.slug) === canonical);
  if (same.length > 0) return same.slice(0, limit);
  if (asked.length < 3) return [];
  return index.cities
    .filter((city) => city.slug.startsWith(asked) || canonicalCitySlug(city.slug).startsWith(canonical))
    .slice(0, limit);
}

/* ------------------------------------------------------------------ results */

export type HireSearchPair = Readonly<{
  trade: HireTrade;
  city: HireCity;
  /** Live people on the page. */
  real: number;
  /** Demonstration records on the page; never part of `real`. */
  demo: number;
  /** The trade answered the trade text exactly (always true when no trade was asked). */
  exact: boolean;
  href: string;
  /** "Welders in Pune". */
  title: string;
}>;

export type HireSearchResult = Readonly<{
  query: HireSearchQuery;
  /** The trade as it may be printed (a matched trade's own label when one answered exactly), or null. */
  tradeLabel: string | null;
  /** The city as it may be printed (the matched city's own label when there is one), or null. */
  cityLabel: string | null;
  /** Trades on public passports that answer the trade text; empty when none does or none was asked. */
  trades: readonly HireTradeMatch[];
  /** Cities on public passports that answer the city text; empty when none does or none was asked. */
  cities: readonly HireCity[];
  /** Pages with at least one live member that answer everything asked, best first. */
  live: readonly HireSearchPair[];
  /** Pages that answer but hold demonstration records only. */
  samples: readonly HireSearchPair[];
  /** With a trade and a city asked and no live answer: the same trades in other cities (live only). */
  elsewhere: readonly HireSearchPair[];
  /** With a trade and a city asked and no live answer: other trades in that city (live only). */
  inCity: readonly HireSearchPair[];
}>;

function pairOf(trade: HireTrade, city: HireCity, combo: HireCombo, exact: boolean): HireSearchPair {
  return {
    trade,
    city,
    real: combo.real,
    demo: combo.demo,
    exact,
    href: hirePath(trade.slug, city.slug),
    title: hirePageTitle(trade, city),
  };
}

function bestFirst(a: HireSearchPair, b: HireSearchPair): number {
  return Number(b.exact) - Number(a.exact) || b.real - a.real || b.demo - a.demo || a.title.localeCompare(b.title);
}

/** Sentence case for a typed trade ("structural welder" -> "Structural welder"); mixed case is kept. */
function sentenceCase(text: string): string {
  return text === text.toLowerCase() ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/** Word capitals for a typed city ("new delhi" -> "New Delhi"); mixed case is kept. */
function wordCase(text: string): string {
  if (text !== text.toLowerCase()) return text;
  return text.replace(/(^|[\s-])(\p{L})/gu, (_, gap: string, letter: string) => gap + letter.toUpperCase());
}

function printableTrade(text: string, trades: readonly HireTradeMatch[]): string | null {
  const exact = trades.find((match) => match.exact);
  if (exact) return exact.trade.label;
  const label = cleanHireLabel(text);
  return label ? sentenceCase(label) : null;
}

function printableCity(text: string, cities: readonly HireCity[]): string | null {
  if (cities.length === 1) return cities[0].label;
  const label = hireCity(text)?.label;
  return label ? wordCase(label) : null;
}

/**
 * Every trade and city page that answers the query. A trade alone lists its
 * cities, a city alone lists its trades, and both list the pages for that pair.
 * When a pair has no live member, the same trades elsewhere and other trades in
 * that city are offered, live pages only.
 */
export function searchHireIndex(index: HireIndex, query: HireSearchQuery, limit = HIRE_RESULT_LIMIT): HireSearchResult {
  const tradeAsked = query.trade.length > 0;
  const cityAsked = query.city.length > 0;
  const trades = tradeAsked ? matchHireTrades(index, query.trade) : [];
  const cities = cityAsked ? matchHireCities(index, query.city) : [];
  const tradeMatches = new Map(trades.map((match) => [match.trade.slug, match]));
  const citySlugs = new Set(cities.map((city) => city.slug));
  const tradeBySlug = new Map(index.trades.map((trade) => [trade.slug, trade]));
  const cityBySlug = new Map(index.cities.map((city) => [city.slug, city]));
  const matching: HireSearchPair[] = [];
  const elsewhere: HireSearchPair[] = [];
  const inCity: HireSearchPair[] = [];
  if (tradeAsked || cityAsked) {
    for (const combo of index.combos) {
      const trade = tradeBySlug.get(combo.tradeSlug);
      const city = cityBySlug.get(combo.citySlug);
      if (!trade || !city) continue;
      const match = tradeMatches.get(combo.tradeSlug);
      const tradeOk = !tradeAsked || Boolean(match);
      const cityOk = !cityAsked || citySlugs.has(combo.citySlug);
      if (tradeOk && cityOk) matching.push(pairOf(trade, city, combo, match?.exact ?? true));
      else if (tradeAsked && cityAsked && combo.real > 0) {
        if (tradeOk) elsewhere.push(pairOf(trade, city, combo, match?.exact ?? false));
        else if (cityOk) inCity.push(pairOf(trade, city, combo, false));
      }
    }
  }
  const live = matching.filter((pair) => pair.real > 0).sort(bestFirst);
  const samples = matching.filter((pair) => pair.real === 0 && pair.demo > 0).sort(bestFirst);
  const noLive = live.length === 0;
  return {
    query,
    tradeLabel: tradeAsked ? printableTrade(query.trade, trades) : null,
    cityLabel: cityAsked ? printableCity(query.city, cities) : null,
    trades,
    cities,
    live: live.slice(0, limit),
    samples: samples.slice(0, limit),
    elsewhere: noLive ? elsewhere.sort(bestFirst).slice(0, limit) : [],
    inCity: noLive ? inCity.sort(bestFirst).slice(0, limit) : [],
  };
}

/**
 * Suggestions for the two search fields: trades and cities that live members
 * list, most people first. Labels that only demonstration records carry are
 * left out, so a suggestion never points at supply that is not there.
 */
export function hireSearchOptions(index: HireIndex, limit = 60): { trades: string[]; cities: string[] } {
  const liveTrades = liveByTrade(index.combos);
  const liveCities = new Map<string, number>();
  for (const combo of index.combos) {
    if (combo.real > 0) liveCities.set(combo.citySlug, (liveCities.get(combo.citySlug) ?? 0) + combo.real);
  }
  const trades = index.trades
    .filter((trade) => (liveTrades.get(trade.slug) ?? 0) > 0)
    .sort((a, b) => (liveTrades.get(b.slug) ?? 0) - (liveTrades.get(a.slug) ?? 0) || a.label.localeCompare(b.label))
    .map((trade) => trade.label);
  const cities = index.cities
    .filter((city) => liveCities.has(city.slug))
    .sort((a, b) => (liveCities.get(b.slug) ?? 0) - (liveCities.get(a.slug) ?? 0) || a.label.localeCompare(b.label))
    .map((city) => city.label);
  return { trades: [...new Set(trades)].slice(0, limit), cities: [...new Set(cities)].slice(0, limit) };
}

/** The pages with the most live people, for quick links under the search box. Live pages only. */
export function topHirePairs(index: HireIndex, limit = 4): HireSearchPair[] {
  const tradeBySlug = new Map(index.trades.map((trade) => [trade.slug, trade]));
  const cityBySlug = new Map(index.cities.map((city) => [city.slug, city]));
  const out: HireSearchPair[] = [];
  for (const combo of index.combos) {
    if (combo.real <= 0) continue;
    const trade = tradeBySlug.get(combo.tradeSlug);
    const city = cityBySlug.get(combo.citySlug);
    if (trade && city) out.push(pairOf(trade, city, combo, true));
  }
  return out.sort(bestFirst).slice(0, limit);
}

/* ------------------------------------------------------------------ copy */

/** Heading of the results: "Welder in Pune", "Welder by city", "Trades in Pune". */
export function hireSearchHeading(result: HireSearchResult): string {
  const tradeAsked = result.query.trade.length > 0;
  const cityAsked = result.query.city.length > 0;
  if (tradeAsked && cityAsked) return `${result.tradeLabel ?? "That trade"} in ${result.cityLabel ?? "that city"}`;
  if (tradeAsked) return `${result.tradeLabel ?? "That trade"} by city`;
  if (cityAsked) return `Trades in ${result.cityLabel ?? "that city"}`;
  return "Your search";
}

/**
 * One plain sentence when no live page answers, or null when one does.
 * `incomplete` is set when part of the data failed to load or the scan was cut
 * short: "none listed" is then only true of what was read, and the wording says so.
 */
export function hireSearchLine(result: HireSearchResult, options: Readonly<{ incomplete?: boolean }> = {}): string | null {
  if (result.live.length > 0) return null;
  const tradeAsked = result.query.trade.length > 0;
  const cityAsked = result.query.city.length > 0;
  if (!tradeAsked && !cityAsked) return null;
  const read = options.incomplete ? " that loaded" : "";
  const trade = result.tradeLabel ? `“${result.tradeLabel}”` : "that trade";
  const city = result.cityLabel ?? "that city";
  const listsTrade = result.tradeLabel ? `lists ${trade} as a trade` : "lists that trade";
  const givesCity = result.cityLabel ? `gives ${city} as its city` : "gives that city";
  const tradeUnknown = tradeAsked && result.trades.length === 0;
  const cityUnknown = cityAsked && result.cities.length === 0;
  if (tradeUnknown && cityUnknown) return `No public passport${read} ${listsTrade} or ${givesCity} yet.`;
  if (tradeUnknown) return `No public passport${read} ${listsTrade} yet.`;
  if (cityUnknown) return `No public passport${read} ${givesCity} yet.`;
  if (tradeAsked && cityAsked) return `No live passport${read} lists ${trade} in ${city} yet.`;
  if (tradeAsked) return `No live passport${read} lists ${trade} yet.`;
  return `No live passport${read} in ${city} lists a trade yet.`;
}

/**
 * The full directory, searched for the same words. The directories also list
 * passports that give no trade or city, so they can find people /hire cannot.
 * A city that matched exactly one city on record is passed in that spelling.
 */
export function hireDirectoryHref(
  directory: "/professionals" | "/gig-workers",
  result: Pick<HireSearchResult, "query" | "cities">,
): string {
  const params = new URLSearchParams();
  if (result.query.trade) params.set("q", result.query.trade);
  if (result.query.city) {
    const head = result.query.city.split(/[,，]/)[0]?.trim() ?? "";
    params.set("city", result.cities.length === 1 ? result.cities[0].label : head || result.query.city);
  }
  const search = params.toString();
  return search ? `${directory}?${search}` : directory;
}
