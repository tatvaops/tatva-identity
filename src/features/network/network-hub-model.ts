/**
 * Pure helpers for /network: the hub (feature "messaging-network-hub"), the
 * older tabbed page, and the people-row actions (feature
 * "messaging-connection-row-actions"). No data access here, so every rule can
 * be unit tested.
 *
 * Honesty rules these helpers keep:
 * - a count is a number only when its read succeeded (null otherwise, never a fake 0);
 * - a reason line is built only from facts that were really compared, and only
 *   from facts the other person shows publicly.
 */
import { audienceAllows, publicViewer } from "@/lib/domain/visibility";
import type { PublicProfile } from "@/lib/types/identity";

export const NETWORK_HUB_KEY = "messaging-network-hub";
export const CONNECTION_ROW_ACTIONS_KEY = "messaging-connection-row-actions";

export const NETWORK_SECTIONS = [
  "overview",
  "pending",
  "invites",
  "sent",
  "connections",
  "followers",
  "following",
  "worked",
  "colleagues",
  "discover",
] as const;

export type NetworkSection = (typeof NETWORK_SECTIONS)[number];

/** Friendly spellings people may type or older links may carry. A Map, so "constructor" is not a key. */
const SECTION_ALIASES: ReadonlyMap<string, NetworkSection> = new Map([
  ["requests", "pending"],
  ["incoming", "pending"],
  ["invitations", "invites"],
  ["outgoing", "sent"],
  ["suggestions", "discover"],
  ["worked-with", "worked"],
  ["organisation", "colleagues"],
  ["organization", "colleagues"],
]);

export function isNetworkSection(value: unknown): value is NetworkSection {
  return typeof value === "string" && (NETWORK_SECTIONS as readonly string[]).includes(value);
}

/** `?tab=` to a section. Anything unknown is the overview. */
export function parseNetworkSection(raw: string | readonly string[] | null | undefined): NetworkSection {
  const first = Array.isArray(raw) ? raw[0] : raw;
  const value = typeof first === "string" ? first.trim().toLowerCase() : "";
  if (isNetworkSection(value)) return value;
  return SECTION_ALIASES.get(value) ?? "overview";
}

export function networkHref(section: NetworkSection): string {
  return section === "overview" ? "/network" : `/network?tab=${section}`;
}

export const SECTION_LABEL: Readonly<Record<NetworkSection, string>> = {
  overview: "Overview",
  pending: "Requests",
  invites: "Team invitations",
  sent: "Sent requests",
  connections: "Connections",
  followers: "Followers",
  following: "Following",
  worked: "Worked with",
  colleagues: "Shared organisation",
  discover: "Suggestions",
};

/* ------------------------------------------------------------------ */
/* Older tabbed page (hub switched off)                                 */
/* ------------------------------------------------------------------ */

export type LegacyTab = "pending" | "invites" | "connections" | "followers" | "following" | "worked" | "colleagues" | "discover";

const LEGACY_TABS: readonly LegacyTab[] = ["pending", "invites", "connections", "followers", "following", "worked", "colleagues", "discover"];

/**
 * Which tab the older page opens on. A tab named in the link wins. Without one
 * the page opens on Requests while requests are waiting, otherwise on
 * Connections. An unknown request count (failed read) never forces Requests.
 */
export function legacyDefaultTab(focus: string | null | undefined, pendingCount: number | null): LegacyTab {
  const section = focus ? parseNetworkSection(focus) : "overview";
  if ((LEGACY_TABS as readonly string[]).includes(section)) return section as LegacyTab;
  return pendingCount !== null && pendingCount > 0 ? "pending" : "connections";
}

/* ------------------------------------------------------------------ */
/* Counts and navigation                                                */
/* ------------------------------------------------------------------ */

type ReadResult = { data: readonly unknown[]; meta: { error: string | null } };

/** The number of rows a read returned, or null when the read failed. */
export function countOrNull(result: ReadResult | null | undefined): number | null {
  if (!result || result.meta.error) return null;
  return result.data.length;
}

export type SectionCounts = Partial<Record<NetworkSection, number | null>>;

export type NetworkNavItem = {
  section: NetworkSection;
  label: string;
  href: string;
  /** Null when the count was not read or the read failed: show no number. */
  count: number | null;
  /** Something is waiting for the member (requests, team invitations). */
  attention: boolean;
  current: boolean;
};

export type NetworkNavGroup = { id: string; label: string | null; items: NetworkNavItem[] };

/**
 * The hub's list navigation (desktop rail and phone select), grouped.
 * Team invitations and sent requests are listed only while there are some;
 * Shared organisation only for members with a current organisation. The open
 * section is always listed, so the control never loses its current value.
 */
export function networkNav(input: {
  current: NetworkSection;
  counts: SectionCounts;
  hasOrganisation: boolean;
}): NetworkNavGroup[] {
  const { current, counts, hasOrganisation } = input;
  const countOf = (section: NetworkSection) => {
    const value = counts[section];
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
  };
  const item = (section: NetworkSection): NetworkNavItem => {
    const count = countOf(section);
    return {
      section,
      label: SECTION_LABEL[section],
      href: networkHref(section),
      count,
      attention: (section === "pending" || section === "invites") && count !== null && count > 0,
      current: section === current,
    };
  };
  const listed = (section: NetworkSection, visible: boolean) => (visible || section === current ? [item(section)] : []);
  const someWaiting = (section: NetworkSection) => (countOf(section) ?? 0) > 0;

  const groups: NetworkNavGroup[] = [
    { id: "overview", label: null, items: [item("overview")] },
    {
      id: "waiting",
      label: "Waiting for you",
      items: [item("pending"), ...listed("invites", someWaiting("invites")), ...listed("sent", someWaiting("sent"))],
    },
    { id: "network", label: "Your network", items: [item("connections"), item("followers"), item("following")] },
    { id: "work", label: "Through work", items: [item("worked"), ...listed("colleagues", hasOrganisation)] },
    { id: "discover", label: "Discover", items: [item("discover")] },
  ];
  return groups.filter((group) => group.items.length > 0);
}

/** Option text for the phone select: "Requests (2)". */
export function navOptionLabel(item: Pick<NetworkNavItem, "label" | "count">): string {
  return item.count === null ? item.label : `${item.label} (${item.count.toLocaleString("en-IN")})`;
}

/* ------------------------------------------------------------------ */
/* Reason lines                                                         */
/* ------------------------------------------------------------------ */

function cleanNames(values: readonly (string | null | undefined)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

function sameText(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function plural(count: number, one: string, many = `${one}s`) {
  return `${count.toLocaleString("en-IN")} ${count === 1 ? one : many}`;
}

/** "Both on Courtyard Villa", "Both on Courtyard Villa and 2 more projects". Null without a project name. */
export function workedWithReason(projectNames: readonly (string | null | undefined)[]): string | null {
  const names = cleanNames(projectNames);
  if (names.length === 0) return null;
  if (names.length === 1) return `Both on ${names[0]}`;
  const more = names.length - 1;
  return `Both on ${names[0]} and ${more} more ${more === 1 ? "project" : "projects"}`;
}

/** The city a person shows to everyone, or null when they keep it to a smaller audience. */
export function publicCity(profile: Pick<PublicProfile, "city" | "locationVisibleTo">): string | null {
  if (!audienceAllows(profile.locationVisibleTo, publicViewer())) return null;
  return profile.city?.trim() || null;
}

export type SuggestionPerson = Pick<
  PublicProfile,
  "city" | "locationVisibleTo" | "currentOrganisationId" | "experienceVisibleTo" | "industriesServed"
>;

export type SuggestionSignals = {
  /** Catalogue names of the skills both people list. */
  sharedSkills: readonly (string | null | undefined)[];
  /** The viewer's current organisation name, when it was read. */
  organisationName?: string | null;
};

/**
 * Up to two honest reasons for a suggestion, strongest first, built from the
 * same inputs the ranking uses (same organisation, shared skills, same city,
 * a shared industry). The other person's organisation counts only when they
 * show their work history publicly, and their city only when they show it
 * publicly. With nothing in common the list is empty: no invented reason.
 */
export function suggestionReasons(viewer: SuggestionPerson, candidate: SuggestionPerson, signals: SuggestionSignals): string[] {
  const reasons: string[] = [];

  if (
    viewer.currentOrganisationId &&
    viewer.currentOrganisationId === candidate.currentOrganisationId &&
    audienceAllows(candidate.experienceVisibleTo, publicViewer())
  ) {
    const org = signals.organisationName?.trim();
    reasons.push(org ? `Also at ${org}` : "Same organisation");
  }

  const skills = cleanNames(signals.sharedSkills);
  if (skills.length === 1) {
    reasons.push(`You both list ${skills[0]}`);
  } else if (skills.length === 2 && `${skills[0]} and ${skills[1]}`.length <= 32) {
    reasons.push(`You both list ${skills[0]} and ${skills[1]}`);
  } else if (skills.length >= 2) {
    reasons.push(`${skills.length} shared skills`);
  }

  const theirCity = publicCity(candidate);
  const myCity = viewer.city?.trim();
  if (theirCity && myCity && sameText(theirCity, myCity)) reasons.push(`Also in ${theirCity}`);

  const industry = cleanNames(candidate.industriesServed).find((value) =>
    viewer.industriesServed.some((mine) => typeof mine === "string" && sameText(mine, value)),
  );
  if (industry) reasons.push(`Also works in ${inSentence(industry)}`);

  return reasons.slice(0, 2);
}

/** "Hospitality" reads as "hospitality" mid-sentence; acronyms such as "MEP services" stay as written. */
function inSentence(value: string) {
  const first = value.split(" ")[0] ?? "";
  if (first.length > 1 && first === first.toUpperCase()) return value;
  return value.charAt(0).toLowerCase() + value.slice(1);
}

export function reasonLine(reasons: readonly string[]): string | null {
  return reasons.length > 0 ? reasons.join(" · ") : null;
}

/* ------------------------------------------------------------------ */
/* Ordering                                                             */
/* ------------------------------------------------------------------ */

export type ConnectionStateLike = "connect" | "pending" | "incoming" | "connected";

const STATE_RANK: Readonly<Record<ConnectionStateLike, number>> = { connect: 0, incoming: 1, pending: 2, connected: 3 };

function stateRank(state: ConnectionStateLike | undefined): number {
  return state && Object.hasOwn(STATE_RANK, state) ? STATE_RANK[state] : STATE_RANK.connect;
}

const nameCollator = new Intl.Collator("en", { sensitivity: "base", numeric: true });

/**
 * People you have worked with, the ones you can still act on first: not yet
 * connected, then requests waiting either way, then connections. Within each,
 * more shared projects first, then by name.
 */
export function orderWorkedWith<T extends { person: { id: string; fullName: string }; projects: readonly unknown[] }>(
  rows: readonly T[],
  states: Readonly<Record<string, ConnectionStateLike | undefined>>,
): T[] {
  return [...rows].sort((a, b) => {
    const rank = stateRank(states[a.person.id]) - stateRank(states[b.person.id]);
    if (rank !== 0) return rank;
    const shared = b.projects.length - a.projects.length;
    if (shared !== 0) return shared;
    return nameCollator.compare(a.person.fullName, b.person.fullName) || a.person.id.localeCompare(b.person.id);
  });
}

/**
 * Suggestions without the people you have worked with. The overview already
 * lists those with the project you share, so nobody appears twice with two
 * Connect buttons.
 */
export function withoutWorkedWith<T extends { person: { id: string } }>(
  suggestions: readonly T[],
  worked: readonly { person: { id: string } }[],
): T[] {
  const workedIds = new Set(worked.map((row) => row.person.id));
  return suggestions.filter((item) => !workedIds.has(item.person.id));
}

/* ------------------------------------------------------------------ */
/* Copy                                                                 */
/* ------------------------------------------------------------------ */

/** "1 request you sent is waiting for an answer." Null when there are none or the count is unknown. */
export function sentRequestsLine(count: number | null): string | null {
  if (count === null || count <= 0) return null;
  return count === 1
    ? "1 request you sent is waiting for an answer."
    : `${count.toLocaleString("en-IN")} requests you sent are waiting for an answer.`;
}

/** WhatsApp text for inviting a colleague, with the member's public passport link. */
export function colleagueInviteText(url: string, productName = "Tatva IDENTITI"): string {
  return `Here is my work passport on ${productName}. Make yours and connect with me: ${url}`;
}

export function whatsappShareHref(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/* ------------------------------------------------------------------ */
/* Locally dismissed suggestions                                        */
/* ------------------------------------------------------------------ */

/** Most dismissed suggestions kept in this browser; the oldest drop off first. */
export const DISMISSED_LIMIT = 200;

const ID_PATTERN = /^[0-9a-f-]{8,64}$/i;

export function dismissedStorageKey(userId: string): string {
  return `identiti:network:dismissed-suggestions:${userId}`;
}

/** Reads the stored list; anything malformed reads as an empty list. */
export function parseDismissed(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    const ids = value.filter((id): id is string => typeof id === "string" && ID_PATTERN.test(id));
    return [...new Set(ids)].slice(-DISMISSED_LIMIT);
  } catch {
    return [];
  }
}

export function addDismissed(list: readonly string[], id: string): string[] {
  if (!ID_PATTERN.test(id)) return [...list];
  return [...list.filter((value) => value !== id), id].slice(-DISMISSED_LIMIT);
}

export function removeDismissed(list: readonly string[], id: string): string[] {
  return list.filter((value) => value !== id);
}
