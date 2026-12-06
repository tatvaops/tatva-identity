/**
 * Request checks for JSON-only, same-site POST endpoints (OTP send / verify).
 *
 * A browser always sends Origin on a cross-site POST, and an HTML form can only
 * post urlencoded / multipart / text bodies, so requiring application/json and
 * a matching Origin blocks cross-site form posts and login CSRF.
 */

export function isJsonContentType(contentType: string | null | undefined): boolean {
  if (!contentType) return false;
  const mediaType = contentType.split(";")[0]?.trim().toLowerCase();
  return mediaType === "application/json";
}

function normaliseHost(host: string | null | undefined): string | null {
  const value = host?.split(",")[0]?.trim().toLowerCase();
  return value ? value : null;
}

/**
 * True when the request is not demonstrably cross-site.
 * - No Origin header (curl, server-to-server, some same-origin requests): allowed.
 * - Origin "null" (sandboxed iframe, file://, some redirects): rejected.
 * - Otherwise the Origin host must equal the Host (or X-Forwarded-Host) header.
 * - Sec-Fetch-Site: cross-site is rejected outright.
 */
export function isSameOriginRequest(headers: Pick<Headers, "get">): boolean {
  if (headers.get("sec-fetch-site")?.trim().toLowerCase() === "cross-site") return false;

  const origin = headers.get("origin")?.trim();
  if (!origin) return true;
  if (origin === "null") return false;

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }

  const allowed = [normaliseHost(headers.get("host")), normaliseHost(headers.get("x-forwarded-host"))].filter(
    (value): value is string => Boolean(value),
  );
  return allowed.includes(originHost);
}

export type JsonPostRejection = { status: 403 | 415; error: string };

/** Shared gate for the OTP routes. Returns null when the request may proceed. */
export function rejectUnsafeJsonPost(headers: Pick<Headers, "get">): JsonPostRejection | null {
  if (!isSameOriginRequest(headers)) {
    return { status: 403, error: "This request was blocked. Reload the page and try again." };
  }
  if (!isJsonContentType(headers.get("content-type"))) {
    return { status: 415, error: "Send the request as JSON." };
  }
  return null;
}
