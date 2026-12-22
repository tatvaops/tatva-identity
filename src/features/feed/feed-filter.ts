import { partitionSamples, type SampleCandidate } from "@/lib/domain/sample-records";

/**
 * Which posts /feed shows, and what fills its side rails. Pure.
 */

export type FeedViewKind = "all" | "following";

export const FEED_VIEWS: readonly { value: FeedViewKind; label: string }[] = [
  { value: "all", label: "All" },
  { value: "following", label: "Following" },
];

/** `?view=` from the URL: "following", or "all" for anything else (missing, repeated, unknown). */
export function parseFeedView(raw: string | string[] | null | undefined): FeedViewKind {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" && value.trim().toLowerCase() === "following" ? "following" : "all";
}

/** The address of a view. "All" is plain /feed, so existing links keep working. */
export function feedViewHref(view: FeedViewKind): string {
  return view === "following" ? "/feed?view=following" : "/feed";
}

/**
 * At most this many ids go into one Following read. The ids travel in the request URL (about
 * 39 characters each once encoded), and gateways commonly refuse a request line over 8 KB; at
 * the cap the filter stays near 6.3 KB. Beyond the cap the view covers the first ones listed
 * (connections first, then the people and organisations followed most recently).
 */
export const FOLLOWING_SOURCE_CAP = { people: 120, organisations: 40 } as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export type FollowRow = Readonly<{ person_id?: string | null; organisation_id?: string | null }>;
export type ConnectionRow = Readonly<{ requester_id?: string | null; addressee_id?: string | null }>;

export type FollowingSources = { people: string[]; organisations: string[] };

/**
 * Whose posts the Following view shows: accepted connections and followed people, then
 * followed organisations. Never the viewer, never anyone the viewer blocked or muted, each id
 * once, capped (see FOLLOWING_SOURCE_CAP).
 */
export function followingSources(input: {
  viewerId: string;
  follows: readonly FollowRow[] | null | undefined;
  connections: readonly ConnectionRow[] | null | undefined;
  hidden?: ReadonlySet<string> | null;
}): FollowingSources {
  const viewer = input.viewerId.toLowerCase();
  const hidden = input.hidden ?? new Set<string>();
  const people = new Set<string>();
  const organisations = new Set<string>();
  const addPerson = (id: string | null | undefined) => {
    if (!isUuid(id)) return;
    const key = id.toLowerCase();
    if (key === viewer || hidden.has(id) || hidden.has(key)) return;
    if (people.size < FOLLOWING_SOURCE_CAP.people) people.add(key);
  };
  for (const row of input.connections ?? []) {
    const requester = row.requester_id?.toLowerCase();
    addPerson(requester === viewer ? row.addressee_id : row.requester_id);
  }
  for (const row of input.follows ?? []) {
    if (row.person_id) addPerson(row.person_id);
    else if (isUuid(row.organisation_id) && organisations.size < FOLLOWING_SOURCE_CAP.organisations) {
      organisations.add(row.organisation_id.toLowerCase());
    }
  }
  return { people: [...people], organisations: [...organisations] };
}

/** How many people and organisations the view draws from. */
export function followingSourceCount(sources: FollowingSources): number {
  return sources.people.length + sources.organisations.length;
}

/**
 * The PostgREST or-group that keeps only their posts, for `.or()`. Null when there is nobody
 * to show, so the caller can skip the read.
 */
export function followingAuthorFilter(sources: FollowingSources): string | null {
  const groups: string[] = [];
  const people = sources.people.filter(isUuid);
  const organisations = sources.organisations.filter(isUuid);
  if (people.length > 0) groups.push(`author_profile_id.in.(${people.join(",")})`);
  if (organisations.length > 0) groups.push(`author_organisation_id.in.(${organisations.join(",")})`);
  return groups.length > 0 ? groups.join(",") : null;
}

/**
 * The few rows a side rail shows. With the sample fold on, live and curated rows come first and
 * machine-made filler only fills the places left, so a rail is never emptied by the fold.
 */
export function railRows<T extends SampleCandidate>(rows: readonly T[], limit: number, foldSamples: boolean): T[] {
  const size = Math.max(0, Math.floor(limit));
  if (!foldSamples) return rows.slice(0, size);
  const { primary, samples } = partitionSamples(rows, { enabled: true });
  return [...primary, ...samples].slice(0, size);
}
