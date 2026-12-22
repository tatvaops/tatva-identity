import { mapPost } from "@/lib/data/mappers";
import { isPastEndError, pastEndTotal } from "@/lib/data/list-guards";
import { hiddenAuthorIds } from "@/lib/data/network";
import { listFail, listOk, pageRange, unconfiguredList, type ListResult } from "@/lib/data/query";
import { followingAuthorFilter, followingSourceCount, followingSources } from "@/features/feed/feed-filter";
import { logEvent } from "@/lib/observability/log";
import { createServerSupabase } from "@/lib/supabase/server";
import type { Post } from "@/lib/types/identity";

/** Rows read per source table; FOLLOWING_SOURCE_CAP then caps what goes into the post read. */
const SOURCE_ROWS = 1000;

export type FollowingFeed = ListResult<Post> & {
  /** People and organisations this view draws from. Null when that could not be read. */
  sources: number | null;
};

function failed(loader: string, error: { code?: string; message?: string } | null, sources: number | null): FollowingFeed {
  logEvent("error", "db.query_failed", { loader, error_code: error?.code ?? null });
  return { ...listFail<Post>(error?.message), sources };
}

/**
 * The Following view of the feed: posts by the viewer's accepted connections, the people they
 * follow and the organisations they follow, newest first. People the viewer blocked or muted
 * are left out before the read, so the total is exact. Uses the member's own client: Row Level
 * Security decides which follows, connections and posts come back.
 */
export async function listFollowingPosts(input: {
  viewerId: string;
  page: number;
  pageSize: number;
}): Promise<FollowingFeed> {
  const supabase = await createServerSupabase();
  if (!supabase) return { ...unconfiguredList<Post>(), sources: null };

  const [follows, connections, hidden] = await Promise.all([
    supabase
      .from("follows")
      .select("person_id, organisation_id")
      .eq("follower_id", input.viewerId)
      // Newest follows first, so past the cap the view keeps the people followed most recently.
      .order("created_at", { ascending: false })
      .limit(SOURCE_ROWS),
    supabase
      .from("connections")
      .select("requester_id, addressee_id")
      .eq("status", "accepted")
      .or(`requester_id.eq.${input.viewerId},addressee_id.eq.${input.viewerId}`)
      .limit(SOURCE_ROWS),
    hiddenAuthorIds(input.viewerId),
  ]);
  if (follows.error) return failed("listFollowingPosts.follows", follows.error, null);
  if (connections.error) return failed("listFollowingPosts.connections", connections.error, null);

  const sources = followingSources({
    viewerId: input.viewerId,
    follows: follows.data,
    connections: connections.data,
    hidden,
  });
  const count = followingSourceCount(sources);
  const filter = followingAuthorFilter(sources);
  if (!filter) return { ...listOk<Post>([], 0), sources: count };

  const range = pageRange({ page: input.page, pageSize: input.pageSize }, 20);
  let query = supabase
    .from("posts")
    .select("*, post_media(storage_path)", { count: "exact" })
    .is("hidden_at", null)
    .or(filter)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (range) query = query.range(range.from, range.to);
  const { data, error, count: total } = await query;
  // A page past the last post is an empty page, not a failed read.
  if (isPastEndError(error)) return { ...listOk<Post>([], pastEndTotal(error)), sources: count };
  if (error) return failed("listFollowingPosts", error, count);
  return { ...listOk((data ?? []).map(mapPost), total ?? undefined), sources: count };
}
