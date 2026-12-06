/**
 * Reading the owner-only analytics functions social_profile_view_stats() and
 * social_search_appearance_stats(). Both count events for auth.uid() only and
 * never return who viewed or searched. They are defined in a separate migration;
 * until it is applied (or if it fails), Insights says the numbers are not
 * available instead of falling back to reading viewer or searcher identities.
 */

export type VisibilityStats = {
  /** False when the counting functions are missing or failed: show an honest notice, not zeros. */
  available: boolean;
  profileViews: number | null;
  uniqueViewers: number | null;
  searchAppearances: number | null;
};

export const UNAVAILABLE_VISIBILITY_STATS: VisibilityStats = {
  available: false,
  profileViews: null,
  uniqueViewers: null,
  searchAppearances: null,
};

const VIEW_TOTAL_KEYS = ["total_views", "view_count", "views", "profile_views", "total"] as const;
const UNIQUE_VIEWER_KEYS = ["unique_viewers", "unique_viewer_count", "unique_views", "viewers"] as const;
const SEARCH_KEYS = ["total_appearances", "appearance_count", "appearances", "search_appearances", "total"] as const;

function toCount(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return Math.floor(value);
  // bigint columns arrive as strings through PostgREST.
  if (typeof value === "string" && /^\d{1,15}$/.test(value)) return Number.parseInt(value, 10);
  return null;
}

/** The first row of an RPC result, whether it returned a row, a set or a scalar. */
function firstRow(data: unknown): Record<string, unknown> | number | null {
  const row = Array.isArray(data) ? data[0] : data;
  if (row === null || row === undefined) return null;
  const scalar = toCount(row);
  if (scalar !== null) return scalar;
  return typeof row === "object" ? (row as Record<string, unknown>) : null;
}

function pick(row: Record<string, unknown> | number | null, keys: readonly string[]): number | null {
  if (row === null) return null;
  if (typeof row === "number") return keys === UNIQUE_VIEWER_KEYS ? null : row;
  for (const key of keys) {
    const count = toCount(row[key]);
    if (count !== null) return count;
  }
  return null;
}

type RpcReply = { data: unknown; error: { message?: string; code?: string } | null };

/** Combine the two RPC replies. Any error makes the whole block unavailable. */
export function visibilityStatsFrom(views: RpcReply, searches: RpcReply): VisibilityStats {
  if (views.error || searches.error) return UNAVAILABLE_VISIBILITY_STATS;
  const viewRow = firstRow(views.data);
  const searchRow = firstRow(searches.data);
  const profileViews = pick(viewRow, VIEW_TOTAL_KEYS);
  const uniqueViewers = pick(viewRow, UNIQUE_VIEWER_KEYS);
  const searchAppearances = pick(searchRow, SEARCH_KEYS);
  // An empty result for a person with no events means zero, not unknown.
  return {
    available: true,
    profileViews: profileViews ?? (viewRow === null ? 0 : null),
    uniqueViewers: uniqueViewers ?? (viewRow === null ? 0 : null),
    searchAppearances: searchAppearances ?? (searchRow === null ? 0 : null),
  };
}
