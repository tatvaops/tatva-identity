import { publicMediaUrl } from "@/lib/media/public-url";
import { readCapped } from "@/lib/poster/poster-media";
import { supabaseUrl } from "@/lib/supabase/env";
import {
  OG_COMPACT_ABOVE_BYTES,
  OG_MEDIA_MAX_BYTES,
  OG_MEDIA_MAX_PIXELS,
  OG_MEDIA_TIMEOUT_MS,
  drawableWithoutResize,
  isAllowedMediaUrl,
  planOgImage,
  sniffImageType,
} from "@/lib/og/og-media-rules";

function dataUri(type: string, bytes: Uint8Array): string {
  return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
}

/** next/og loads sharp this same optional way; Next.js installs it for image optimisation. */
async function loadSharp() {
  try {
    return (await import("sharp")).default;
  } catch {
    return null;
  }
}

/**
 * A smaller JPEG of the picture, or null when sharp is unavailable or cannot
 * read it. Used for WebP (an allowed upload format the card renderer accepts
 * but draws blank) and for anything large in bytes or pixels, which only slows
 * the drawing down: the biggest slot on the card is 420 x 630.
 */
async function toCardJpeg(bytes: Uint8Array): Promise<Uint8Array | null> {
  const sharp = await loadSharp();
  if (!sharp) return null;
  try {
    // The header was checked already; the limit also covers a file whose header lies.
    return await sharp(bytes, { limitInputPixels: OG_MEDIA_MAX_PIXELS, sequentialRead: true })
      .rotate()
      .resize({ width: 840, height: 840, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82 })
      .toBuffer();
  } catch {
    return null;
  }
}

/**
 * A finished card with a photo in it is a large PNG (often over 500 KB), which
 * some messaging apps refuse to preview. Re-encode it with a palette; the
 * original is kept when sharp is unavailable or the result is not smaller.
 */
export async function compactPng(png: ArrayBuffer): Promise<ArrayBuffer | Uint8Array> {
  if (png.byteLength <= OG_COMPACT_ABOVE_BYTES) return png;
  const sharp = await loadSharp();
  if (!sharp) return png;
  try {
    const smaller = await sharp(Buffer.from(png)).png({ palette: true, quality: 90, effort: 4 }).toBuffer();
    return smaller.byteLength < png.byteLength ? smaller : png;
  } catch {
    return png;
  }
}

/**
 * A record's real image as a data URI the card renderer can draw, or null so
 * the card shows the monogram. Null covers every failure: no image, an address
 * the server may not fetch (anything but this project's public bucket, and the
 * seed photo host unless the record is a demonstration record), a slow or
 * failed response, an oversized file, a pixel size that cannot be read or is
 * too large to decode cheaply, or a format the renderer cannot decode. The
 * card is never held up by its picture.
 */
export async function loadOgImage(path: string | null | undefined, options: { demo?: boolean } = {}): Promise<string | null> {
  const url = publicMediaUrl(path);
  if (!isAllowedMediaUrl(url, supabaseUrl(), { demo: options.demo === true })) return null;
  try {
    const response = await fetch(url as string, {
      signal: AbortSignal.timeout(OG_MEDIA_TIMEOUT_MS),
      redirect: "error",
      cache: "no-store",
      // No WebP here: hosts that negotiate the format then answer with JPEG or PNG.
      headers: { accept: "image/jpeg,image/png,image/gif" },
    });
    const declared = Number(response.headers.get("content-length") ?? 0);
    if (!response.ok || declared > OG_MEDIA_MAX_BYTES) {
      await response.body?.cancel().catch(() => undefined);
      return null;
    }
    // Read chunk by chunk and abandon the download at the cap: a response
    // without a Content-Length is never buffered whole.
    const bytes = await readCapped(response, OG_MEDIA_MAX_BYTES);
    if (!bytes || bytes.length === 0) return null;
    const type = sniffImageType(bytes);
    if (!type) return null;
    // Byte size says nothing about decoding cost: a small file can declare a
    // huge canvas. The plan is made from the pixel size in the header.
    const plan = planOgImage(bytes);
    if (plan === "reject") return null;
    if (plan === "direct") return dataUri(type, bytes);
    const jpeg = await toCardJpeg(bytes);
    if (jpeg) return dataUri("image/jpeg", jpeg);
    // No resizer: a picture with few pixels is still drawn as it is; otherwise the monogram.
    return drawableWithoutResize(bytes) ? dataUri(type, bytes) : null;
  } catch {
    return null;
  }
}
