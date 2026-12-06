/**
 * Which paths need a signed-in session. Pure so it can be unit tested; used by
 * the proxy (src/lib/supabase/middleware.ts). Matching is by whole path
 * segments, so "/companies/new" does not catch a public company whose slug
 * merely starts with "new".
 *
 * This is a convenience redirect, not the security boundary: pages, server
 * actions and Row Level Security still check the session themselves.
 */

/** A path is protected when it equals one of these or sits underneath one. */
const PROTECTED_SECTIONS = [
  "/admin",
  "/messages",
  "/notifications",
  "/settings",
  "/insights",
  "/saved",
  "/graph",
  "/onboarding",
  "/applications",
  "/profile",
  "/network",
  "/connections",
  "/followers",
  "/passport/documents",
  "/jobs/create",
  "/gigs/create",
  "/companies/new",
  "/journals/new",
  "/forum/new",
];

/** Exact paths only (the public passport lives under /passport/<handle>). */
const PROTECTED_EXACT = ["/passport"];

/** Staff-only sub-pages of listings and organisations: /jobs/<id>/edit, /companies/<slug>/edit, ... */
const STAFF_PARENTS = ["jobs", "gigs", "companies"];
const STAFF_LEAVES = ["edit", "applications"];

function normalise(pathname: string) {
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.replace(/\/+$/, "");
  return pathname;
}

export function requiresSignIn(rawPathname: string): boolean {
  const pathname = normalise(rawPathname);
  if (PROTECTED_EXACT.includes(pathname)) return true;
  if (PROTECTED_SECTIONS.some((section) => pathname === section || pathname.startsWith(`${section}/`))) return true;
  const segments = pathname.split("/").filter(Boolean);
  return (
    segments.length === 3 &&
    STAFF_PARENTS.includes(segments[0]) &&
    STAFF_LEAVES.includes(segments[2])
  );
}

/** Paths where an unfinished profile must not be sent to onboarding. */
export function skipsOnboardingGate(pathname: string): boolean {
  return (
    pathname === "/onboarding" ||
    pathname.startsWith("/onboarding/") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/auth/")
  );
}
