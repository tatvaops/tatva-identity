export const AUTH_NEXT_COOKIE = "tatva-auth-next";

const FALLBACK = "/feed";
const PROBE_ORIGIN = "https://identiti.invalid";

/**
 * Where to send someone after sign-in or onboarding. Only same-site paths are
 * allowed; anything else falls back to /feed.
 *
 * The value is resolved the way a browser would resolve it (dot segments,
 * percent-encoding, backslashes) and must still point at this site afterwards,
 * so tricks such as "/.//evil.example" or "/%5Cevil.example" cannot turn into a
 * scheme-relative URL on the way to the browser. The normalised path, query and
 * fragment are returned. A repeated parameter (`?next=/a&next=/b`) reaches a page
 * as an array, which names no single place to go, so it falls back too.
 */
export function safeNextPath(value?: string | string[] | null): string {
  if (typeof value !== "string" || !value || value.length > 2048) return FALLBACK;
  if (!value.startsWith("/") || value.startsWith("//")) return FALLBACK;
  // Backslashes, whitespace (which covers tab, CR and LF) and the remaining control characters.
  if (/[\\\s\u007f]/.test(value) || /[\u0000-\u0008\u000e-\u001f]/.test(value)) return FALLBACK;
  if (/%(?:00|5c|2f%2f)/i.test(value) || value.includes("://")) return FALLBACK;

  let url: URL;
  try {
    url = new URL(value, PROBE_ORIGIN);
  } catch {
    return FALLBACK;
  }
  if (url.origin !== PROBE_ORIGIN) return FALLBACK;
  // After normalisation the path must still be a plain same-site path.
  if (!url.pathname.startsWith("/") || url.pathname.startsWith("//")) return FALLBACK;
  if (url.search.includes("://") || url.hash.includes("://")) return FALLBACK;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Path plus query of the current request, for use as a `next` value. */
export function nextFromRequest(pathname: string, search: string): string {
  return safeNextPath(`${pathname}${search}`);
}
