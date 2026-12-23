/**
 * Job and gig alerts: a member saves the work they want ("Carpenter") and
 * where ("Pune"), and each new opening that names both reaches their
 * notifications. The database trigger opening_alerts_fan_out does the real
 * matching when an opening is published; the functions here prepare what a
 * member types, and repeat the same word rules so pages can say which open
 * listings an alert covers. A test runs both sides on the same words.
 *
 * Matching is literal: every key word of the alert (cut to its trade stem, so
 * Carpenter finds Carpentry) must appear in the opening's title, skills or
 * trade, and the place must appear as whole words in its city or site. No
 * score, no guess.
 *
 * Pure: no data access, no clock.
 */

import { z } from "zod";
import { CITY_ALIASES, STEM_ALIASES, stemWord } from "@/lib/domain/opening-fit";
import { employmentTypeLabel } from "@/lib/domain/opening-filters";
import type { EmploymentType } from "@/lib/types/identity";

/* ---------------------------------------------------------------- limits */

/** Operator switch (/admin/features). Off: no alert buttons, no /jobs/alerts, and new openings notify nobody. */
export const OPENING_ALERTS_FEATURE = "posting-opening-alerts";
export const OPENING_ALERTS_TABLE = "opening_alerts";

/** Alerts one member can keep. The database refuses a sixth. */
export const MAX_OPENING_ALERTS = 5;
/** Alert notifications one member gets in 24 hours. Later matches wait on /jobs/alerts. */
export const ALERT_NOTICES_PER_DAY = 5;

export const ALERT_KEYWORD_MAX = 60;
export const ALERT_PLACE_MAX = 60;
/** Key words kept from "What work?". The database checks the same. */
export const MAX_ALERT_STEMS = 4;
const MAX_STEM_LENGTH = 24;
const MAX_TYPED_WORDS = 6;
const MAX_PLACE_WORDS = 6;
/** A stem shorter than this ("ac", "mep") must be a whole word of the opening; longer ones may begin a word. */
const PREFIX_STEM_MIN = 4;

export const OPENING_ALERTS_PATH = "/jobs/alerts";

/* ----------------------------------------------------------------- types */

export const OPENING_ALERT_KINDS = ["gig", "job", "any"] as const;
export type OpeningAlertKind = (typeof OPENING_ALERT_KINDS)[number];

export const ALERT_EMPLOYMENT_TYPES = ["permanent", "contract", "part_time", "temporary", "internship"] as const;

/** A saved alert, as its owner reads it. */
export type OpeningAlert = {
  id: string;
  kind: OpeningAlertKind;
  keyword: string | null;
  keywordStems: string[];
  place: string | null;
  placeNorm: string | null;
  employmentType: EmploymentType | null;
  paused: boolean;
  createdAt: string;
};

/** What a member asks for before it is saved: the alert sheet's fields. */
export type OpeningAlertDraft = {
  kind: OpeningAlertKind;
  keyword: string | null;
  place: string | null;
  employmentType: EmploymentType | null;
};

/** The columns an alert is saved with. */
export type OpeningAlertKeys = OpeningAlertDraft & { keywordStems: string[]; placeNorm: string | null };

export type AlertCheck<T> = { ok: true; value: T } | { ok: false; error: string };

/* ------------------------------------------------------------ normalising */

/**
 * ASCII words in lower case, "&" read as "and". The database function
 * opening_alert_text takes the same steps in the same order.
 */
export function alertNormalize(value: string | null | undefined): string {
  return (value ?? "")
    .replace(/[^A-Za-z0-9&]+/g, " ")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/ +/g, " ")
    .trim();
}

/** Words that say nothing about the work itself: "Carpenter jobs needed in Pune" keeps "carpenter" and "pune". */
const ALERT_STOP = new Set([
  "a",
  "an",
  "and",
  "or",
  "the",
  "for",
  "with",
  "from",
  "in",
  "at",
  "of",
  "to",
  "on",
  "near",
  "me",
  "my",
  "any",
  "all",
  "new",
  "job",
  "jobs",
  "gig",
  "gigs",
  "work",
  "works",
  "role",
  "roles",
  "opening",
  "openings",
  "vacancy",
  "vacancies",
  "hiring",
  "needed",
  "required",
  "urgent",
  "urgently",
  "immediately",
  "asap",
  "wanted",
]);

/** The key words of "What work?", cut to their trade stems, without repeats, in a fixed order. */
export function alertKeywordStems(keyword: string | null | undefined): string[] {
  const stems = alertNormalize(keyword)
    .split(" ")
    .filter((word) => word.length >= 2 && !ALERT_STOP.has(word))
    .map(stemWord);
  return [...new Set(stems)].sort();
}

/**
 * A place as the database compares it: renamed cities read as their current
 * name, and "Navi Mumbai" kept as one word so it never matches "Mumbai".
 */
export function alertPlaceNorm(place: string | null | undefined): string {
  const words = alertNormalize(place)
    .split(" ")
    .filter(Boolean)
    .map((word) => CITY_ALIASES.get(word) ?? word);
  return ` ${words.join(" ")} `.replace(/ (navi|greater) ([a-z0-9]+)/g, " $1$2").trim();
}

/** Trade words a stem cannot reach ("tiling" for tile), appended to an opening's text. Same list as the database. */
export const ALERT_TEXT_ALIASES: ReadonlyArray<readonly [string, string]> = [...STEM_ALIASES].filter(
  ([word, canon]) => word !== canon,
);

/** An opening's title, skills or trade as alerts search it. Mirrors opening_alert_text. */
export function alertKeywordText(value: string | null | undefined): string {
  const words = alertNormalize(value);
  const padded = ` ${words} `;
  const canon = ALERT_TEXT_ALIASES.filter(([word]) => padded.includes(` ${word} `) || padded.includes(` ${word}s `)).map(
    ([, current]) => current,
  );
  return ` ${[words, ...canon].filter(Boolean).join(" ")} `;
}

/** An opening's place as alerts search it. Mirrors opening_alert_place. */
export function alertPlaceText(value: string | null | undefined): string {
  return ` ${alertPlaceNorm(value)} `;
}

/** Every stem is in the opening's text, and the place, if any, is in its place. Mirrors opening_alert_words_match. */
export function alertWordsMatch(
  stems: readonly string[],
  placeNorm: string | null,
  keywordText: string,
  placeText: string,
): boolean {
  const words = stems.every((stem) => keywordText.includes(stem.length < PREFIX_STEM_MIN ? ` ${stem} ` : ` ${stem}`));
  return words && (placeNorm === null || placeText.includes(` ${placeNorm} `));
}

/* -------------------------------------------------------------- listings */

/** The parts of an opening an alert reads. */
export type AlertListing =
  | {
      kind: "job";
      title: string | null;
      skills: readonly string[];
      city: string | null;
      locality: string | null;
      employmentType: string | null;
    }
  | { kind: "gig"; title: string | null; trade: string | null; siteName: string | null };

/** Same text the database builds when the opening is published. */
export function listingAlertTexts(listing: AlertListing): { keywordText: string; placeText: string } {
  if (listing.kind === "job") {
    return {
      keywordText: alertKeywordText([listing.title, ...listing.skills].filter(Boolean).join(" ")),
      placeText: alertPlaceText([listing.locality, listing.city].filter(Boolean).join(" ")),
    };
  }
  return {
    keywordText: alertKeywordText([listing.trade, listing.title].filter(Boolean).join(" ")),
    placeText: alertPlaceText(listing.siteName),
  };
}

type MatchableAlert = Pick<OpeningAlertKeys, "kind" | "keywordStems" | "placeNorm" | "employmentType">;

/** True when this opening would have reached this alert. */
export function alertMatchesListing(alert: MatchableAlert, listing: AlertListing): boolean {
  if (alert.kind !== "any" && alert.kind !== listing.kind) return false;
  if (alert.employmentType && (listing.kind !== "job" || listing.employmentType !== alert.employmentType)) return false;
  if (alert.keywordStems.length === 0 && alert.placeNorm === null) return false;
  const { keywordText, placeText } = listingAlertTexts(listing);
  return alertWordsMatch(alert.keywordStems, alert.placeNorm, keywordText, placeText);
}

/* ------------------------------------------------------------- checking */

const LINK = /(https?:|www\.|:\/\/|\.(com|in|net|org|io|co)\b|@)/i;
const TYPED = /^[\p{L}\p{N}][\p{L}\p{N} &/+.,'()-]*$/u;

function tidy(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

/** "What work?": up to 60 characters and six words, no links, and at least one key word in English letters. */
export function checkAlertKeyword(raw: string | null | undefined): AlertCheck<{ keyword: string | null; stems: string[] }> {
  const keyword = tidy(raw);
  if (!keyword) return { ok: true, value: { keyword: null, stems: [] } };
  if (keyword.length > ALERT_KEYWORD_MAX) return { ok: false, error: "Keep the work to 60 characters." };
  if (LINK.test(keyword)) return { ok: false, error: "Type the work, not a link or an email." };
  if (!TYPED.test(keyword) || (keyword.match(/\p{N}/gu) ?? []).length > 3) {
    return { ok: false, error: "Use letters for the work, like Carpenter or Site engineer." };
  }
  if (keyword.split(" ").length > MAX_TYPED_WORDS) return { ok: false, error: "Keep the work to six words or fewer." };
  const stems = alertKeywordStems(keyword);
  if (stems.length === 0) return { ok: false, error: "Name the work in English letters, like Carpenter or Electrician." };
  if (stems.length > MAX_ALERT_STEMS) return { ok: false, error: "Use up to 4 key words, like Shuttering carpenter." };
  if (stems.some((stem) => stem.length > MAX_STEM_LENGTH)) return { ok: false, error: "One of those words is too long." };
  return { ok: true, value: { keyword, stems } };
}

/** "Where?": a city or area in English letters, up to 60 characters and six words. */
export function checkAlertPlace(raw: string | null | undefined): AlertCheck<{ place: string | null; placeNorm: string | null }> {
  const place = tidy(raw);
  if (!place) return { ok: true, value: { place: null, placeNorm: null } };
  if (place.length > ALERT_PLACE_MAX) return { ok: false, error: "Keep the place to 60 characters." };
  if (LINK.test(place)) return { ok: false, error: "Type a city or area, not a link." };
  if (!TYPED.test(place)) return { ok: false, error: "Use letters for the place, like Pune or Kharadi, Pune." };
  const placeNorm = alertPlaceNorm(place);
  if (!placeNorm) return { ok: false, error: "Type the place in English letters, like Pune." };
  if (placeNorm.split(" ").length > MAX_PLACE_WORDS) return { ok: false, error: "Keep the place to six words or fewer." };
  return { ok: true, value: { place, placeNorm } };
}

export const openingAlertInputSchema = z.object({
  kind: z.enum(OPENING_ALERT_KINDS),
  keyword: z.string().max(400).nullish(),
  place: z.string().max(400).nullish(),
  employmentType: z.enum(ALERT_EMPLOYMENT_TYPES).nullish(),
});

/** The sheet's fields, checked, with the keys the database matches on. */
export function parseOpeningAlertInput(input: unknown): AlertCheck<OpeningAlertKeys> {
  const parsed = openingAlertInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose gigs, jobs or both, and type the work or a place." };
  const keyword = checkAlertKeyword(parsed.data.keyword);
  if (!keyword.ok) return keyword;
  const place = checkAlertPlace(parsed.data.place);
  if (!place.ok) return place;
  if (!keyword.value.keyword && !place.value.place) {
    return { ok: false, error: "Type the work you want, a place, or both." };
  }
  const employmentType = parsed.data.kind === "job" ? (parsed.data.employmentType ?? null) : null;
  return {
    ok: true,
    value: {
      kind: parsed.data.kind,
      keyword: keyword.value.keyword,
      keywordStems: keyword.value.stems,
      place: place.value.place,
      placeNorm: place.value.placeNorm,
      employmentType,
    },
  };
}

/** The keys a draft would be saved with, or null when it is not a valid alert. */
export function alertDraftKeys(draft: OpeningAlertDraft): OpeningAlertKeys | null {
  const parsed = parseOpeningAlertInput(draft);
  return parsed.ok ? parsed.value : null;
}

/* ---------------------------------------------------------------- labels */

/** "Carpenter in Pune", "Carpenter", or "Gigs in Pune" when only a place is set. */
export function alertLabel(alert: Pick<OpeningAlertDraft, "kind" | "keyword" | "place">): string {
  const what = tidy(alert.keyword);
  const where = tidy(alert.place);
  if (what && where) return `${what} in ${where}`;
  if (what) return what;
  const noun = alert.kind === "job" ? "Jobs" : alert.kind === "gig" ? "Gigs" : "Openings";
  return where ? `${noun} in ${where}` : noun;
}

export function alertKindLabel(kind: OpeningAlertKind): string {
  if (kind === "job") return "Jobs";
  if (kind === "gig") return "Gigs";
  return "Gigs and jobs";
}

/** "Jobs · Contract" or "Gigs". */
export function alertScopeLabel(alert: Pick<OpeningAlertDraft, "kind" | "employmentType">): string {
  const kind = alertKindLabel(alert.kind);
  return alert.kind === "job" && alert.employmentType ? `${kind} · ${employmentTypeLabel(alert.employmentType)}` : kind;
}

/** "Carpenter gigs in Pune", or null when the alert names neither work nor place. */
function alertPhrase(draft: Pick<OpeningAlertDraft, "kind" | "keyword" | "place"> | null, kind: OpeningAlertKind): {
  noun: string;
  phrase: string | null;
} {
  const what = tidy(draft?.keyword);
  const where = tidy(draft?.place);
  const scope = draft?.kind ?? kind;
  let noun = "jobs and gigs";
  if (scope === "job") noun = "jobs";
  else if (scope === "gig") noun = "gigs";
  if (!what && !where) return { noun, phrase: null };
  return { noun, phrase: `${what ? `${what} ` : ""}${noun}${where ? ` in ${where}` : ""}` };
}

/** "Get alerts for new Carpenter gigs in Pune": an offer in the member's own words. */
export function alertInviteLine(draft: Pick<OpeningAlertDraft, "kind" | "keyword" | "place"> | null, kind: OpeningAlertKind): string {
  const { noun, phrase } = alertPhrase(draft, kind);
  return phrase ? `Get alerts for new ${phrase}` : `Get alerts for new ${noun} that match your work`;
}

/**
 * A trade as it reads mid-sentence: "Site engineer" becomes "site engineer". Only a lone capital at the start
 * is lowered, so acronyms and names with other capitals ("MEP engineer", "AutoCAD draughtsman", "Site Engineer")
 * keep the member's spelling.
 */
function tradeMidSentence(text: string): string {
  return /^[A-Z][a-z]/.test(text) && !/[A-Z]/.test(text.slice(1)) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

/**
 * "Alert me about carpenter gigs in Pune": a one-tap start on an empty alerts page. `trade` marks a role or
 * specialisation the member stated, which reads in sentence case; a skill keeps its spelling, since skill
 * names are often products ("Alert me about Revit jobs and gigs"). The saved alert keeps the member's words.
 */
export function alertStartLabel(
  draft: Pick<OpeningAlertDraft, "kind" | "keyword" | "place">,
  { trade = false }: Readonly<{ trade?: boolean }> = {},
): string {
  const keyword = trade ? tradeMidSentence(tidy(draft.keyword)) : draft.keyword;
  const { noun, phrase } = alertPhrase({ ...draft, keyword }, draft.kind);
  return `Alert me about ${phrase ?? noun}`;
}

/** The same search as the database's one-per-search index sees it. */
export function alertSearchKey(alert: Pick<OpeningAlertKeys, "kind" | "keywordStems" | "placeNorm" | "employmentType">): string {
  return [alert.kind, alert.keywordStems.join(" "), alert.placeNorm ?? "", alert.employmentType ?? ""].join("|");
}

/** The saved alert that already covers this draft, if any. */
export function findSameAlert<T extends Pick<OpeningAlertKeys, "kind" | "keywordStems" | "placeNorm" | "employmentType">>(
  alerts: readonly T[],
  draft: OpeningAlertDraft,
): T | null {
  const keys = alertDraftKeys(draft);
  if (!keys) return null;
  const key = alertSearchKey(keys);
  return alerts.find((alert) => alertSearchKey(alert) === key) ?? null;
}

/* ----------------------------------------------------------- suggestions */

function firstKeyword(candidates: readonly (string | null | undefined)[], maxStems = MAX_ALERT_STEMS): string | null {
  for (const candidate of candidates) {
    const checked = checkAlertKeyword(candidate);
    if (checked.ok && checked.value.keyword && checked.value.stems.length <= maxStems) return checked.value.keyword;
  }
  return null;
}

function validPlace(candidate: string | null | undefined): string | null {
  const checked = checkAlertPlace(candidate);
  return checked.ok ? checked.value.place : null;
}

function draftOrNull(draft: OpeningAlertDraft): OpeningAlertDraft | null {
  if (!draft.keyword && !draft.place) return null;
  return alertDraftKeys(draft) ? draft : null;
}

/** The alert a filtered board describes ("Alert me about new matches"), or null when the filters name nothing an alert keeps. */
export function alertDraftFromBoard(input: {
  kind: "job" | "gig";
  query?: string | null;
  city?: string | null;
  trade?: string | null;
  employmentType?: string | null;
}): OpeningAlertDraft | null {
  const keyword = firstKeyword(input.kind === "gig" ? [input.trade, input.query] : [input.query]);
  const employmentType =
    input.kind === "job" && ALERT_EMPLOYMENT_TYPES.includes(input.employmentType as EmploymentType)
      ? (input.employmentType as EmploymentType)
      : null;
  return draftOrNull({ kind: input.kind, keyword, place: validPlace(input.city), employmentType });
}

/** An alert from the member's own passport: their trade or first skill, in their city. */
export function alertDraftFromMember(
  input: { trades: readonly string[]; skills: readonly string[]; city: string | null },
  kind: OpeningAlertKind,
): OpeningAlertDraft | null {
  const keyword = firstKeyword([...input.trades, ...input.skills], 2);
  if (!keyword) return null;
  return draftOrNull({ kind, keyword, place: validPlace(input.city), employmentType: null });
}

/** For a closed job: an alert for the next one like it (its first short skill, or its title, in its city). */
export function alertDraftFromJob(job: { title: string; skills: readonly string[]; city: string | null }): OpeningAlertDraft | null {
  const keyword = firstKeyword([...job.skills, job.title], 3);
  return draftOrNull({ kind: "job", keyword, place: validPlace(job.city), employmentType: null });
}

/** For a closed or full gig: its trade (or title), in the city named at the end of its site. */
export function alertDraftFromGig(gig: { title: string; trade: string | null; siteName: string | null }): OpeningAlertDraft | null {
  const keyword = firstKeyword([gig.trade, gig.title], 3);
  const parts = (gig.siteName ?? "").split(",").map((part) => part.trim()).filter(Boolean);
  const place = parts.length > 1 ? validPlace(parts[parts.length - 1]) : null;
  return draftOrNull({ kind: "gig", keyword, place, employmentType: null });
}

/* ------------------------------------------------------------ db errors */

/** The member-facing text for a failed save. Database words never reach the page. */
export function alertSaveErrorMessage(error: { code?: string | null; message?: string | null; hint?: string | null }): string | null {
  if (error.code === "23505") return "You already have this alert.";
  const text = `${error.hint ?? ""} ${error.message ?? ""}`;
  if (error.code === "P0001" && /opening_alerts_limit/.test(text)) {
    return "You can keep up to 5 alerts. Delete one to add another.";
  }
  return null;
}
