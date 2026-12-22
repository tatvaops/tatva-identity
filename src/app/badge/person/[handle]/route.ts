import { isFeatureEnabled } from "@/lib/features/flags";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";
import { stripBadgeExtension } from "@/lib/embed/badge-key";
import { badgeResponse } from "@/lib/embed/badge-response";
import { loadEmbedPerson } from "@/lib/embed/load";

/** SVG "on IDENTITI" badge for a person. Served as /badge/person/<handle>.svg (the bare path also works). ?theme=dark, ?size=sm. See docs/embed-badges.md. */
export async function GET(request: Request, context: { params: Promise<{ handle: string }> }) {
  if (!(await isFeatureEnabled(SURFACE_FLAGS.embedBadges))) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  }
  const { handle } = await context.params;
  return badgeResponse(request, await loadEmbedPerson(stripBadgeExtension(handle)));
}
