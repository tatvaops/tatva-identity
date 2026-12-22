import {
  BADGE_CACHE_CONTROL,
  BADGE_CONTENT_TYPE,
  parseBadgeSize,
  parseBadgeTheme,
  renderBadgeSvg,
} from "@/lib/embed/badge-svg";
import type { EmbedLoad } from "@/lib/embed/load";

/** Turn a loaded record into the SVG badge response shared by both badge routes. */
export function badgeResponse(request: Request, loaded: EmbedLoad): Response {
  if (loaded.status === "missing") {
    return new Response("Not found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  if (loaded.status === "unavailable") {
    return new Response("Badge temporarily unavailable", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "60" },
    });
  }
  const params = new URL(request.url).searchParams;
  const svg = renderBadgeSvg(loaded.subject, {
    theme: parseBadgeTheme(params.get("theme")),
    size: parseBadgeSize(params.get("size")),
  });
  return new Response(svg, {
    status: 200,
    headers: {
      "Content-Type": BADGE_CONTENT_TYPE,
      "Cache-Control": BADGE_CACHE_CONTROL,
      "X-Content-Type-Options": "nosniff",
      // An image with no scripts or external loads, safe to fetch from any site.
      "Access-Control-Allow-Origin": "*",
      "Cross-Origin-Resource-Policy": "cross-origin",
      "X-Robots-Tag": "noindex",
    },
  });
}
