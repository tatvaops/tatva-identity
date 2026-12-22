import { buildJsonFeed, serializeJsonFeed } from "@/lib/feeds/job-feeds";
import { loadFeedOpenings } from "@/lib/feeds/load";
import { isFeatureEnabled } from "@/lib/features/flags";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";
import { FEED_CONTENT_TYPES, feedResponse, feedSwitchedOff, feedUnavailable } from "@/lib/feeds/respond";

export const dynamic = "force-dynamic";

/** JSON Feed 1.1 of open jobs and gigs. Signed-out view only; cached at the edge for 10 minutes (plus at most 60 s stale while it refreshes). */
export async function GET() {
  if (!(await isFeatureEnabled(SURFACE_FLAGS.jobFeeds))) return feedSwitchedOff();
  const load = await loadFeedOpenings();
  if (!load.ok) return feedUnavailable();
  return feedResponse(serializeJsonFeed(buildJsonFeed(load.items, load.origin)), FEED_CONTENT_TYPES.json);
}
