import { publicMediaUrl } from "@/lib/media/public-url";
import { supabaseUrl } from "@/lib/supabase/env";
import {
  POSTER_MEDIA_ACCEPT,
  POSTER_MEDIA_MAX_BYTES,
  POSTER_MEDIA_TIMEOUT_MS,
  isAllowedPosterMediaUrl,
  posterImageIsDrawable,
} from "@/lib/poster/poster-text";

/** The body, read chunk by chunk, or null as soon as it grows past `max` bytes (the download is then abandoned). */
export async function readCapped(response: Response, max: number): Promise<Uint8Array | null> {
  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > max) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/**
 * A record's real image as a data URI the poster renderer can draw, or null so
 * the poster shows the monogram. Null covers every failure: no image, an
 * address the server may not fetch, a redirect, a slow or failed response, an
 * oversized file, oversized pixel dimensions or a format the renderer cannot
 * decode. The stored path is always resolved through the app's public media
 * helper first and the result is checked against the allow-list (this
 * project's public bucket; the seed photo host for demonstration records
 * only), so no arbitrary host is ever requested.
 */
export async function loadPosterImage(path: string | null | undefined, options: { demo?: boolean } = {}): Promise<string | null> {
  const url = publicMediaUrl(path);
  if (!isAllowedPosterMediaUrl(url, supabaseUrl(), { demo: options.demo === true })) return null;
  try {
    const response = await fetch(url as string, {
      signal: AbortSignal.timeout(POSTER_MEDIA_TIMEOUT_MS),
      redirect: "error",
      cache: "no-store",
      headers: { accept: POSTER_MEDIA_ACCEPT },
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      return null;
    }
    const declared = Number(response.headers.get("content-length") ?? 0);
    if (declared > POSTER_MEDIA_MAX_BYTES) {
      await response.body?.cancel().catch(() => undefined);
      return null;
    }
    const bytes = await readCapped(response, POSTER_MEDIA_MAX_BYTES);
    if (!bytes || bytes.length === 0) return null;
    // Type and pixel size are read from the file itself before the renderer decodes it.
    const type = posterImageIsDrawable(bytes);
    if (!type) return null;
    return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
  } catch {
    return null;
  }
}
