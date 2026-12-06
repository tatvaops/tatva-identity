/** Supabase SSR session cookies: `sb-<project-ref>-auth-token`, optionally chunked as `.0`, `.1`, ... */
const SUPABASE_SESSION_COOKIE = /^sb-.+-auth-token(?:\.\d+)?$/;

export const PUBLIC_DISCOVERY_CACHE = "public, s-maxage=60, stale-while-revalidate=300";
export const PRIVATE_NO_STORE = "private, no-store";

export function hasSupabaseSessionCookie(cookieNames: Iterable<string>): boolean {
  for (const name of cookieNames) {
    if (SUPABASE_SESSION_COOKIE.test(name)) return true;
  }
  return false;
}

/**
 * The discovery loaders read through the cookie-bound Supabase client, so a
 * signed-in request is evaluated under that user's RLS. Only the anonymous
 * result is shared through the CDN; anything that might be personalised is
 * never stored.
 */
export function discoveryCacheControl(cookieNames: Iterable<string>): string {
  return hasSupabaseSessionCookie(cookieNames) ? PRIVATE_NO_STORE : PUBLIC_DISCOVERY_CACHE;
}
