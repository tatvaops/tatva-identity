/**
 * "For you" on the jobs and gigs boards: which open roles and gigs fit a
 * signed-in member, and the plain reason for each.
 *
 * Every reason names something the member stated and the opening states: a
 * skill the opening lists (or is titled after), a role they want, their
 * headline or occupation title, their city or a place they want to work, or
 * the kind of work they said they are open to. Nothing is inferred past that.
 * An opening that shares nothing scores 0 and is left out. The score only
 * orders the list: it is never shown as a percentage, a rating or a rank.
 *
 * Pure: no data access, no clock.
 */

import { openingFactValue } from "@/lib/domain/opening-facts";
import {
  containsPlaceRun,
  isGenericToken,
  labelTokens,
  normalizeLabel,
  placeTokens,
  tokenMatches,
  tokensCovered,
} from "@/lib/domain/opening-fit";
import { professionalTitleLabel } from "@/lib/domain/professional-titles";
import { ROLE_TITLE_IDS } from "@/lib/hire/taxonomy";
import type {
  AvailabilityStatus,
  EmploymentType,
  GigPost,
  JobPost,
  OccupationMode,
  ProfessionalTitle,
  PublicProfile,
} from "@/lib/types/identity";

/* ----------------------------------------------------------------- types */

/** What a member stated on their passport, as the matcher reads it. */
export type OpeningMatchMember = {
  skills: string[];
  preferredRoles: string[];
  /** The passport's specialisation, split into its parts ("Modular kitchens / Wardrobes"). */
  specialisations?: string[];
  professionalTitle: ProfessionalTitle | null;
  headline: string | null;
  city: string | null;
  locality: string | null;
  /** Preferred work locations and preferred cities, in that order. */
  preferredPlaces: string[];
  occupationMode: OccupationMode | null;
  availabilityStatus: AvailabilityStatus | null;
};

/** What an opening states, as the matcher reads it. Seed filler is already dropped. */
export type OpeningMatchTarget =
  | {
      kind: "job";
      title: string | null;
      skills: string[];
      place: string | null;
      employmentType: EmploymentType | string;
    }
  | { kind: "gig"; title: string | null; trade: string | null; place: string | null };

export type OpeningMatchReasonKind =
  | "skill"
  | "role"
  | "trade"
  | "headline"
  | "title"
  | "locality"
  | "city"
  | "place"
  | "work";

export type OpeningMatchReason = { kind: OpeningMatchReasonKind; text: string };

export type OpeningMatch = {
  score: number;
  reasons: OpeningMatchReason[];
  /**
   * The member's own words that matched, for a one-line card: "Carpentry ·
   * Pune". Set only on a real match.
   */
  summary?: string;
};

export type OpeningMatchReadiness = {
  /** Anything at all to match on: skills, roles, a headline, an occupation title or a place. */
  canMatch: boolean;
  /**
   * No skills and no roles they want. Only a place, a headline or a title can
   * match, so the board asks for skills and roles.
   */
  thin: boolean;
  missingSkills: boolean;
  missingRoles: boolean;
  missingPlace: boolean;
  /** The member's availability says they are looking for roles (jobs) or for gigs right now. */
  openToRoles: boolean;
  openToGigs: boolean;
};

/* ---------------------------------------------------------------- limits */

const MAX_SKILLS = 40;
const MAX_ROLES = 12;
const MAX_PLACES = 12;
const MAX_HEADLINE_SEGMENTS = 6;
const MAX_LABEL = 80;
/** Longest member text printed inside a reason. Longer text is cut with an ellipsis. */
const MAX_REASON_LABEL = 44;

/** Weights order the list only. A stated "what" (skill, role) outranks a place. */
const WEIGHT = {
  skill: 40,
  extraSkill: 8,
  role: 32,
  headline: 18,
  title: 10,
  locality: 22,
  city: 18,
  place: 12,
  work: 5,
} as const;

/* ---------------------------------------------------------- label tokens */

/*
 * Same rules as labelsOverlap in opening-fit.ts (the word rules are shared,
 * and a test keeps the two in step), on labels tokenised once: a member's
 * skills are compared with every listing.
 */
type Label = { text: string; key: string; tokens: string[]; distinctive: string[] };

function toLabel(value: string | null | undefined): Label | null {
  const text = value?.replace(/\s+/g, " ").trim() ?? "";
  if (!text || text.length > MAX_LABEL) return null;
  const key = normalizeLabel(text);
  if (!key) return null;
  const tokens = labelTokens(key);
  return { text, key, tokens, distinctive: tokens.filter((token) => !isGenericToken(token)) };
}

/** Two labels name the same thing (labelsOverlap in opening-fit.ts). */
function overlaps(a: Label, b: Label): boolean {
  if (a.key === b.key) return true;
  if (a.tokens.length === 0 || b.tokens.length === 0) return false;
  if (!a.distinctive.some((token) => b.distinctive.some((other) => tokenMatches(token, other)))) return false;
  if (a.tokens.length === b.tokens.length) return tokensCovered(a.tokens, b.tokens) || tokensCovered(b.tokens, a.tokens);
  const [shorter, longer] = a.tokens.length < b.tokens.length ? [a.tokens, b.tokens] : [b.tokens, a.tokens];
  return tokensCovered(shorter, longer);
}

/** Exported for the test that keeps it in step with labelsOverlap. */
export function matchLabelsOverlap(left: string, right: string): boolean {
  const a = toLabel(left);
  const b = toLabel(right);
  return Boolean(a && b && overlaps(a, b));
}

/**
 * A role the member stated, named by an opening's title or trade. A role made
 * only of broad words ("Supervisor", "Engineer") is a real choice the member
 * made, so it counts when the opening names every one of those words.
 */
function roleNamed(role: Label, by: Label): boolean {
  if (overlaps(role, by)) return true;
  return role.tokens.length > 0 && role.distinctive.length === 0 && tokensCovered(role.tokens, by.tokens);
}

/* ---------------------------------------------------------------- places */

type Place = { text: string; key: string; tokens: string[] };

function toPlace(value: string | null | undefined): Place | null {
  const text = value?.replace(/\s+/g, " ").trim() ?? "";
  if (!text || text.length > MAX_LABEL) return null;
  const tokens = placeTokens(text);
  return tokens.length > 0 ? { text, key: tokens.join(" "), tokens } : null;
}

/**
 * The place both name, for the reason text, or null. "Pune" matches a site
 * called "Skyline Towers, Pune"; a member in "Hinjewadi, Pune" matches a role
 * in "Pune". The shorter name is the one printed.
 */
function sharedPlace(member: Place, opening: Place): string | null {
  if (member.key === opening.key) return opening.text;
  if (containsPlaceRun(opening.tokens, member.tokens)) return member.text;
  if (containsPlaceRun(member.tokens, opening.tokens)) return opening.text;
  return null;
}

/* --------------------------------------------------------------- display */

function clip(text: string): string {
  return text.length > MAX_REASON_LABEL ? `${text.slice(0, MAX_REASON_LABEL - 1).trimEnd()}…` : text;
}

/** Member text as typed, with a capital first letter when it was typed all lower case. */
function displayLabel(text: string): string {
  const shown = text === text.toLowerCase() ? text.charAt(0).toUpperCase() + text.slice(1) : text;
  return clip(shown);
}

/** Place names typed all lower case get a capital on each word ("navi mumbai" -> "Navi Mumbai"). */
function displayPlace(text: string): string {
  if (text !== text.toLowerCase()) return clip(text);
  return clip(text.replace(/(^|[\s,(-])(\p{L})/gu, (_, lead: string, letter: string) => lead + letter.toUpperCase()));
}

/** "Uses your skill: Carpentry", or two names and a count when the opening names more. */
function skillReason(skills: Label[]): string {
  const first = displayLabel(skills[0].text);
  if (skills.length === 1) return "Uses your skill: " + first;
  const both = first + ", " + displayLabel(skills[1].text);
  if (both.length <= MAX_REASON_LABEL) {
    const extra = skills.length - 2;
    return "Uses your skills: " + both + (extra > 0 ? " +" + extra : "");
  }
  return "Uses your skills: " + first + " +" + (skills.length - 1);
}

/* ---------------------------------------------------------------- member */

function cleanList(values: readonly (string | null | undefined)[], max: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const text = value?.replace(/\s+/g, " ").trim() ?? "";
    if (!text || text.length > MAX_LABEL) continue;
    const key = normalizeLabel(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= max) break;
  }
  return out;
}

function cleanText(value: string | null | undefined): string | null {
  return value?.replace(/\s+/g, " ").trim() || null;
}

/**
 * The name the skills mapper prints when a skill row has no catalogue name.
 * It is a fallback, not something the member listed, so it never matches.
 */
const UNNAMED_SKILL_KEY = "skill";

export type MatchProfile = Pick<
  PublicProfile,
  | "preferredRoles"
  | "professionalTitle"
  | "headline"
  | "city"
  | "locality"
  | "preferredWorkLocations"
  | "preferredCities"
  | "occupationMode"
  | "availabilityStatus"
> &
  Partial<Pick<PublicProfile, "specialisation">>;

/**
 * Parts of a free-text list a member typed: "Carpenter / Joiner; Polisher"
 * gives three. Each part is trimmed; blanks and parts too long to be a label are dropped.
 */
export function splitStatedLabels(values: readonly (string | null | undefined)[]): string[] {
  return values.flatMap((value) =>
    typeof value === "string" ? value.split(/[,;/|]/).map((part) => part.replace(/\s+/g, " ").trim()) : [],
  );
}

/** The matcher's view of a passport and the skill names it lists. */
export function matchMemberFrom(profile: MatchProfile, skillNames: readonly string[]): OpeningMatchMember {
  const roles = cleanList(splitStatedLabels(profile.preferredRoles ?? []), MAX_ROLES);
  const roleKeys = new Set(roles.map(normalizeLabel));
  return {
    skills: cleanList(
      skillNames.filter((name) => typeof name === "string" && normalizeLabel(name) !== UNNAMED_SKILL_KEY),
      MAX_SKILLS,
    ),
    preferredRoles: roles,
    specialisations: cleanList(splitStatedLabels([profile.specialisation]), MAX_ROLES).filter(
      (part) => !roleKeys.has(normalizeLabel(part)),
    ),
    professionalTitle: profile.professionalTitle ?? null,
    headline: cleanText(profile.headline),
    city: cleanText(profile.city),
    locality: cleanText(profile.locality),
    preferredPlaces: cleanList([...(profile.preferredWorkLocations ?? []), ...(profile.preferredCities ?? [])], MAX_PLACES),
    occupationMode: profile.occupationMode ?? null,
    availabilityStatus: profile.availabilityStatus ?? null,
  };
}

/** The professional title, when it names an occupation ("Engineer"), not a way of working ("White collar"). */
function occupationTitle(title: ProfessionalTitle | null): string | null {
  if (!title || !ROLE_TITLE_IDS.includes(title)) return null;
  return professionalTitleLabel(title);
}

/**
 * Parts of a headline that can name a role: "Site engineer | Civil | Pune"
 * gives three. Parts that are one of the member's own places are left out
 * (the place is matched on its own), as are parts too short or long to be a role.
 */
export function headlineSegments(headline: string | null | undefined, places: readonly (string | null | undefined)[] = []): string[] {
  if (!headline) return [];
  const placeKeys = new Set(places.map((place) => toPlace(place)?.key).filter((key): key is string => Boolean(key)));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of headline.split(/[|,/·•;:+]|\s[-–—]\s/)) {
    const text = part.replace(/\s+/g, " ").trim();
    if (text.length < 3 || text.length > 60) continue;
    const place = toPlace(text);
    if (place && placeKeys.has(place.key)) continue;
    const key = normalizeLabel(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= MAX_HEADLINE_SEGMENTS) break;
  }
  return out;
}

function memberPlaces(member: OpeningMatchMember): string[] {
  return [member.city, member.locality, ...member.preferredPlaces].filter((place): place is string => Boolean(place));
}

export function openingMatchReadiness(member: OpeningMatchMember): OpeningMatchReadiness {
  const missingSkills = member.skills.length === 0;
  const missingRoles = member.preferredRoles.length === 0;
  const missingPlace = !member.city && !member.locality && member.preferredPlaces.length === 0;
  const thin = missingSkills && missingRoles && (member.specialisations ?? []).length === 0;
  const hasTitle = occupationTitle(member.professionalTitle) !== null;
  const hasHeadline = headlineSegments(member.headline, memberPlaces(member)).length > 0;
  const status = member.availabilityStatus;
  const openToAny = status === "open_to_opportunities" || status === "available_immediately";
  return {
    canMatch: !thin || !missingPlace || hasTitle || hasHeadline,
    thin,
    missingSkills,
    missingRoles,
    missingPlace,
    openToRoles: openToAny || status === "open_to_jobs",
    openToGigs: openToAny || status === "open_to_gigs",
  };
}

/**
 * Whether a member who said what they do, and matched nothing, is told so.
 * Only when their availability says they are looking for this kind of work:
 * anyone else would read the line as noise on every visit.
 */
export function forYouShowsEmptyLine(readiness: OpeningMatchReadiness, noun: "role" | "gig"): boolean {
  if (readiness.thin) return false;
  return noun === "role" ? readiness.openToRoles : readiness.openToGigs;
}

/* --------------------------------------------------------------- targets */

/** A job as the matcher reads it. Seed filler ("Demonstration ...") is dropped first. */
export function jobMatchTarget(job: Pick<JobPost, "title" | "skills" | "city" | "employmentType">): OpeningMatchTarget {
  return {
    kind: "job",
    title: openingFactValue(job.title),
    skills: (job.skills ?? []).map((skill) => openingFactValue(skill)).filter((skill): skill is string => Boolean(skill)),
    place: openingFactValue(job.city),
    employmentType: job.employmentType,
  };
}

/** A gig as the matcher reads it. Its place is the site name, which usually carries the city. */
export function gigMatchTarget(gig: Pick<GigPost, "title" | "trade" | "siteName">): OpeningMatchTarget {
  return {
    kind: "gig",
    title: openingFactValue(gig.title),
    trade: openingFactValue(gig.trade),
    place: openingFactValue(gig.siteName),
  };
}

/* --------------------------------------------------------------- scoring */

type PreparedMember = {
  member: OpeningMatchMember;
  skills: Label[];
  roles: Label[];
  specialisations: Label[];
  headline: Label[];
  title: Label | null;
  city: Place | null;
  locality: Place | null;
  preferred: Place[];
  thin: boolean;
};

function nonNull<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}

function prepare(member: OpeningMatchMember): PreparedMember {
  const city = toPlace(member.city);
  const locality = toPlace(member.locality);
  return {
    member,
    skills: member.skills.slice(0, MAX_SKILLS).map(toLabel).filter(nonNull),
    roles: member.preferredRoles.slice(0, MAX_ROLES).map(toLabel).filter(nonNull),
    specialisations: (member.specialisations ?? []).slice(0, MAX_ROLES).map(toLabel).filter(nonNull),
    headline: headlineSegments(member.headline, memberPlaces(member)).map(toLabel).filter(nonNull),
    title: toLabel(occupationTitle(member.professionalTitle)),
    city,
    // A locality that only repeats the city adds nothing.
    locality: locality?.key === city?.key ? null : locality,
    preferred: member.preferredPlaces.slice(0, MAX_PLACES).map(toPlace).filter(nonNull),
    thin: member.skills.length === 0 && member.preferredRoles.length === 0 && (member.specialisations ?? []).length === 0,
  };
}

/** The kind of work the member said they are open to, when this opening is that kind. */
function workReason(member: OpeningMatchMember, target: OpeningMatchTarget): string | null {
  const status = member.availabilityStatus;
  if (target.kind === "gig") {
    if (status === "open_to_gigs") return "Gig work, like you prefer";
    // The passport's work kind is "Skilled trade / gig worker".
    if (member.occupationMode === "blue_collar") return "For gig workers, like you";
    return null;
  }
  // "Open to jobs" reads "Open to longer-term roles"; "Open to gigs" reads "short or shift-based work".
  if (status === "open_to_jobs" && target.employmentType === "permanent") return "Long-term role, like you prefer";
  if (status === "open_to_gigs" && target.employmentType === "temporary") return "Short-term work, like you prefer";
  return null;
}

type Scored = { reason: OpeningMatchReason; weight: number; words: string };

function placeReason(member: PreparedMember, target: OpeningMatchTarget): Scored | null {
  const place = toPlace(target.place);
  if (!place) return null;
  const city = member.city ? sharedPlace(member.city, place) : null;
  if (city) {
    // A locality counts only when the opening names it inside the member's city:
    // "Sector 15" is a place in many cities.
    if (member.locality && containsPlaceRun(place.tokens, member.locality.tokens)) {
      const words = displayPlace(member.locality.text);
      return { reason: { kind: "locality", text: `In ${words}, your locality` }, weight: WEIGHT.locality, words };
    }
    const words = displayPlace(city);
    return { reason: { kind: "city", text: `In ${words}, your city` }, weight: WEIGHT.city, words };
  }
  for (const preferred of member.preferred) {
    const shared = sharedPlace(preferred, place);
    if (shared) {
      const words = displayPlace(shared);
      return { reason: { kind: "place", text: `In ${words}, where you want to work` }, weight: WEIGHT.place, words };
    }
  }
  return null;
}

/**
 * The role, specialisation, headline or occupation title the opening names:
 * at most one, the most specific first.
 */
function statedWorkReason(member: PreparedMember, named: Label[], asks: Label[], skills: Label[]): Scored | null {
  const role = member.roles.find((wanted) => named.some((label) => roleNamed(wanted, label)));
  if (role) {
    const words = displayLabel(role.text);
    return { reason: { kind: "role", text: "Role you want: " + words }, weight: WEIGHT.role, words };
  }
  // A specialisation is the member's trade: the opening may name it as a skill or in its title.
  const trade = member.specialisations.find(
    (part) => !skills.some((skill) => skill.key === part.key) && asks.some((label) => overlaps(part, label)),
  );
  if (trade) {
    const words = displayLabel(trade.text);
    return { reason: { kind: "trade", text: "Your specialisation: " + words }, weight: WEIGHT.role, words };
  }
  // A headline part that only repeats a matched skill says nothing new.
  const segment = member.headline.find(
    (part) => !skills.some((skill) => skill.key === part.key) && named.some((label) => overlaps(part, label)),
  );
  if (segment) {
    const words = displayLabel(segment.text);
    const text = segment.text.length <= MAX_REASON_LABEL ? "Matches your headline: " + words : "Matches your headline";
    return { reason: { kind: "headline", text }, weight: WEIGHT.headline, words };
  }
  const title = member.title;
  if (title && named.some((label) => roleNamed(title, label))) {
    return { reason: { kind: "title", text: "Matches your title: " + title.text }, weight: WEIGHT.title, words: title.text };
  }
  return null;
}

function scorePrepared(member: PreparedMember, target: OpeningMatchTarget): OpeningMatch {
  const title = toLabel(target.title);
  const trade = target.kind === "gig" ? toLabel(target.trade) : null;
  // What the opening is: its title, and its trade for a gig.
  const named = [title, trade].filter(nonNull);
  // What it asks for: its listed skills or trade, and its title.
  const asks = target.kind === "job" ? [...target.skills.map(toLabel).filter(nonNull), ...named] : named;

  const reasons: OpeningMatchReason[] = [];
  let score = 0;

  const skills = member.skills.filter((skill) => asks.some((label) => overlaps(skill, label)));
  // The member's own words that matched, for the one-line summary.
  const words: string[] = [];
  if (skills.length > 0) {
    score += WEIGHT.skill + WEIGHT.extraSkill * Math.min(skills.length - 1, 2);
    reasons.push({ kind: "skill", text: skillReason(skills) });
    words.push(displayLabel(skills[0].text));
  }
  const stated = statedWorkReason(member, named, asks, skills);
  if (stated) {
    score += stated.weight;
    reasons.push(stated.reason);
    if (words.length === 0) words.push(stated.words);
  }

  const place = placeReason(member, target);
  // A place, or the kind of work, is never a fit on its own for someone who said what they do.
  // Without skills or roles a place is the best there is, and the board asks for more.
  if (reasons.length === 0 && (!place || !member.thin)) return { score: 0, reasons: [] };
  if (place) {
    score += place.weight;
    reasons.push(place.reason);
    words.push(place.words);
  }
  const work = workReason(member.member, target);
  if (work) {
    score += WEIGHT.work;
    reasons.push({ kind: "work", text: work });
  }
  return { score, reasons, summary: clip(words.join(" · ")) };
}

/** How well one opening fits one member, with the reason for each point. Score 0 means no real match. */
export function scoreOpening(member: OpeningMatchMember, target: OpeningMatchTarget): OpeningMatch {
  return scorePrepared(prepare(member), target);
}

/**
 * Openings that fit, best first. Ties keep the order given (newest, or
 * nearest for gigs). Openings with no real match are left out.
 */
export function rankOpenings<T>(
  items: readonly T[],
  member: OpeningMatchMember,
  toTarget: (item: T) => OpeningMatchTarget,
  limit = Number.POSITIVE_INFINITY,
): { item: T; match: OpeningMatch }[] {
  const prepared = prepare(member);
  const scored: { item: T; index: number; match: OpeningMatch }[] = [];
  items.forEach((item, index) => {
    const match = scorePrepared(prepared, toTarget(item));
    if (match.score > 0) scored.push({ item, index, match });
  });
  scored.sort((a, b) => b.match.score - a.match.score || a.index - b.index);
  return scored.slice(0, Math.max(0, limit)).map(({ item, match }) => ({ item, match }));
}

/* ------------------------------------------------------------------ copy */

export type ForYouNudgeLink = { editor: "skill" | "availability"; label: string };

/** The passport edit windows that would give the matcher more to go on, most useful first. */
export function forYouNudgeLinks(readiness: OpeningMatchReadiness): ForYouNudgeLink[] {
  const links: ForYouNudgeLink[] = [];
  if (readiness.missingSkills) links.push({ editor: "skill", label: "Add skills" });
  if (readiness.missingRoles && readiness.missingPlace) links.push({ editor: "availability", label: "Add roles and city" });
  else if (readiness.missingRoles) links.push({ editor: "availability", label: "Add roles you want" });
  else if (readiness.missingPlace) links.push({ editor: "availability", label: "Add your city" });
  return links;
}

/** The honest line when a member stated what they do and no open listing names it. */
export function forYouEmptyLine(readiness: OpeningMatchReadiness, noun: "role" | "gig"): string {
  const plural = noun === "role" ? "roles" : "gigs";
  const named = [
    readiness.missingSkills ? null : "your skills",
    readiness.missingRoles ? null : "the roles you want",
  ].filter(nonNull);
  return `None of the newest open ${plural} name ${named.length > 0 ? named.join(" or ") : "anything on your passport"} yet.`;
}
