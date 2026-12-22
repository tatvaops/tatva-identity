/** Response helpers shared by the /feeds/* route handlers. */

/**
 * Ten minutes at a shared cache, and at most one more minute of a stale copy
 * while it refreshes. The stale window is short on purpose (the badges use the
 * same 60 s): a listing that was closed or taken down by an operator leaves
 * the feed within about 11 minutes, not the 70 a one-hour window would allow.
 */
export const FEED_CACHE_CONTROL = "public, s-maxage=600, stale-while-revalidate=60";

export const FEED_CONTENT_TYPES = {
  rss: "application/rss+xml; charset=utf-8",
  json: "application/feed+json; charset=utf-8",
  indeed: "application/xml; charset=utf-8",
} as const;

export function feedResponse(body: string, contentType: string): Response {
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": FEED_CACHE_CONTROL,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** The feeds are switched off in the operator console (posting-job-feeds). */
export function feedSwitchedOff(): Response {
  return new Response("Not found\n", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

/** The database could not be read. Never cached, so the feed recovers as soon as the database does. */
export function feedUnavailable(): Response {
  return new Response("Feed temporarily unavailable. Try again shortly.\n", {
    status: 503,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "Retry-After": "120",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
