/**
 * Switch keys for whole public surfaces (routes, not widgets). Pure strings, so
 * server routes (isFeatureEnabled) and client share sheets (useFeature) share
 * them. Each is registered in src/lib/features/registry and defaults to on.
 */
export const SURFACE_FLAGS = {
  /** /poster/... PNGs and the poster buttons in share sheets. */
  sharePosters: "posting-share-posters",
  /** /feeds/jobs.xml, /feeds/jobs.json, /feeds/indeed.xml and the feed links in page heads. */
  jobFeeds: "posting-job-feeds",
  /** /hire and /hire/<trade>/<city>, and their sitemap entries. */
  hirePages: "posting-hire-pages",
  /** /verify, the site gate check. */
  gateCheck: "passport-gate-check",
  /** /badge/... SVG badges and /embed/... iframe cards. */
  embedBadges: "passport-embed-badges",
} as const;
