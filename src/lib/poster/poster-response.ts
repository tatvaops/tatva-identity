import { isFeatureEnabled } from "@/lib/features/flags";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";
import type { PosterLoad } from "@/lib/poster/poster-data";
import { createRenderGate } from "@/lib/poster/poster-gate";
import type { PosterModel } from "@/lib/poster/poster-model";
import { renderPosterPng } from "@/lib/poster/poster-render";
import {
  POSTER_CACHE_CONTROL,
  contentDisposition,
  canonicalPosterRequest,
  parsePosterFormat,
  posterFilename,
  wantsDownload,
  type PosterKind,
} from "@/lib/poster/poster-text";

const PLAIN = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

/** Posters drawn at once in one server instance, and how many more may wait. */
const gate = createRenderGate(3, 12);

function filenameParts(poster: PosterModel): string[] {
  if (poster.type === "listing") return [poster.title, poster.organisationName];
  if (poster.type === "company") return [poster.slug];
  return [poster.handle];
}

function busy(retryAfter: string): Response {
  return new Response("Poster temporarily unavailable", { status: 503, headers: { ...PLAIN, "Retry-After": retryAfter } });
}

/**
 * The response shared by the four poster routes.
 *
 * Any address other than the canonical one is answered with a permanent
 * redirect before anything is read or drawn. The canonical address ends in
 * ".png": `?format=square` picks the 1080 x 1080 poster (default: 1080 x 1920
 * story) and `?download=1` sends it as an attachment with a readable filename.
 * A record that is missing, hidden, closed or has nothing to advertise is a
 * plain 404; a failed read, a drawing error or a full queue is a 503, never a
 * wrong poster.
 */
export async function posterResponse(
  request: Request,
  kind: PosterKind,
  segment: string,
  load: (key: string) => Promise<PosterLoad<PosterModel>>,
): Promise<Response> {
  if (!(await isFeatureEnabled(SURFACE_FLAGS.sharePosters))) return new Response("Not found", { status: 404, headers: PLAIN });
  const target = canonicalPosterRequest(request.url, kind, segment);
  if (!target) return new Response("Not found", { status: 404, headers: PLAIN });
  if (!target.isCanonical) {
    return new Response(null, {
      status: 308,
      headers: { Location: target.canonical, "Cache-Control": POSTER_CACHE_CONTROL, "X-Robots-Tag": "noindex" },
    });
  }
  const params = new URL(request.url).searchParams;
  const format = parsePosterFormat(params.get("format"));

  const outcome = await gate.run(async () => {
    const loaded = await load(target.key);
    if (loaded.status !== "ok") return loaded;
    try {
      return { status: "ok" as const, poster: loaded.poster, png: await renderPosterPng(loaded.poster, format) };
    } catch {
      return { status: "unavailable" as const };
    }
  });
  if (!outcome.ok) return busy("5");
  const result = outcome.value;
  if (result.status === "missing") return new Response("Not found", { status: 404, headers: PLAIN });
  if (result.status === "unavailable" || !("png" in result)) return busy("60");

  const filename = posterFilename(kind, filenameParts(result.poster), format);
  return new Response(result.png, {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Content-Length": String(result.png.byteLength),
      "Cache-Control": POSTER_CACHE_CONTROL,
      "Content-Disposition": contentDisposition(filename, wantsDownload(params.get("download"))),
      "X-Content-Type-Options": "nosniff",
      // A share image, not a page: the canonical listing or profile is what search engines should index.
      "X-Robots-Tag": "noindex",
    },
  });
}
