/**
 * Paths search engines must not crawl or index: signed-in workspaces, account
 * pages, API and auth endpoints, and every create / edit / applications screen.
 *
 * Three consumers keep the same policy:
 *   - src/app/robots.ts turns ROBOTS_DISALLOW into robots.txt rules;
 *   - next.config.ts sends `X-Robots-Tag: noindex, nofollow` on the matching
 *     path-to-regexp sources (checked against isPrivatePath in the tests);
 *   - isPrivatePath is the reference predicate the tests use.
 */

/** Whole sections: the path itself and everything below it. */
export const PRIVATE_SECTIONS = [
  "/admin",
  "/api",
  "/auth",
  "/messages",
  "/enquiries",
  "/notifications",
  "/settings",
  "/saved",
  "/insights",
  "/applications",
  "/onboarding",
  "/passport/documents",
  "/graph",
  "/network",
  "/connections",
  "/followers",
  "/profile",
  "/feed",
  "/search",
  "/forum/new",
  // Site gate check: a scanning tool that shows a person's checks; never a search result.
  "/verify",
  // Team invite links carry a secret token in the path: never crawled, indexed or cached.
  "/join",
  // Work confirmation links carry a secret token in the path too (the /confirm layout is already noindex).
  "/confirm",
  // Saved passport card for site gates with no signal (already noindex): never a search result.
  "/offline",
] as const;

/**
 * Exact pages whose children are public: /passport is the signed-in workspace
 * while /passport/[handle] is a public passport; /journals/new is a form while
 * /journals/[slug] is a public journal; /jobs/alerts is a member's own alerts
 * while /jobs/[id] is a public listing.
 */
export const PRIVATE_EXACT_PAGES = ["/passport", "/companies/new", "/journals/new", "/projects/new", "/jobs/alerts"] as const;

/** Last path segments that mark a private screen under any public record. */
export const PRIVATE_TRAILING_SEGMENTS = ["edit", "applications", "create"] as const;

/**
 * robots.txt Disallow values. Sections use plain prefixes ending in "/" or at
 * the section boundary; exact pages and trailing segments use "$" (end of URL)
 * and "?" (same page with a query string) so slugs that merely start with the
 * same letters, such as /journals/new-tower or /jobs/editor-role, stay crawlable.
 */
export function robotsDisallowRules(): string[] {
  const rules: string[] = [];
  for (const section of PRIVATE_SECTIONS) {
    rules.push(`${section}$`, `${section}?`, `${section}/`);
  }
  for (const page of PRIVATE_EXACT_PAGES) {
    rules.push(`${page}$`, `${page}?`);
  }
  for (const segment of PRIVATE_TRAILING_SEGMENTS) {
    rules.push(`/*/${segment}$`, `/*/${segment}?`, `/*/${segment}/`);
  }
  return rules;
}

/** Reference predicate for a pathname (no query string). */
export function isPrivatePath(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (PRIVATE_SECTIONS.some((section) => path === section || path.startsWith(`${section}/`))) return true;
  if ((PRIVATE_EXACT_PAGES as readonly string[]).includes(path)) return true;
  const segments = path.split("/").filter(Boolean);
  if (segments.length >= 2 && segments.slice(1).some((segment) => (PRIVATE_TRAILING_SEGMENTS as readonly string[]).includes(segment))) {
    return true;
  }
  return false;
}
