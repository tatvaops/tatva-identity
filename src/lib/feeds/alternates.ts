import type { Metadata } from "next";
import { isFeatureEnabled } from "@/lib/features/flags";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";

type AlternateTypes = NonNullable<NonNullable<Metadata["alternates"]>["types"]>;

/**
 * `<link rel="alternate">` entries that let feed readers find the open-jobs feeds from the
 * listing pages. Returns nothing while the feeds switch is off, so pages never advertise a 404.
 */
export async function jobFeedAlternates(): Promise<AlternateTypes | undefined> {
  if (!(await isFeatureEnabled(SURFACE_FLAGS.jobFeeds))) return undefined;
  return {
    "application/rss+xml": [{ url: "/feeds/jobs.xml", title: "IDENTITI open jobs and gigs (RSS)" }],
    "application/feed+json": [{ url: "/feeds/jobs.json", title: "IDENTITI open jobs and gigs (JSON Feed)" }],
  };
}
