import { isAllowedPosterMediaUrl } from "@/lib/poster/poster-text";

/**
 * Which remote images the card renderer may fetch, and how to recognise the
 * formats it can draw. Media paths come from user-editable records and a
 * stored value may be a full URL, so the server only ever requests what the
 * share posters may request: an object in the public bucket of the configured
 * Supabase project, and the seed photo host for demonstration records only.
 * Another Supabase project, another bucket and a stock photograph on a live
 * record are all refused, and the card then draws the monogram.
 *
 * One rule for posters and preview cards (isAllowedPosterMediaUrl), so the two
 * can never disagree about the same stored path.
 */
export function isAllowedMediaUrl(
  url: string | null | undefined,
  supabaseBase: string | null | undefined,
  options: { demo?: boolean } = {},
): boolean {
  return isAllowedPosterMediaUrl(url, supabaseBase, { demo: options.demo === true });
}

export type OgImageType = "image/png" | "image/jpeg" | "image/gif" | "image/webp";

/** The image type from the first bytes, or null for anything the renderer should not be given. */
export function sniffImageType(bytes: Uint8Array): OgImageType | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "image/gif";
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

/** Largest source image the renderer will embed. Bigger files fall back to the monogram. */
export const OG_MEDIA_MAX_BYTES = 4 * 1024 * 1024;
/** How long one media fetch may take before the card falls back to the monogram. */
export const OG_MEDIA_TIMEOUT_MS = 2500;
/** Source images above this size are always downscaled before drawing (see planOgImage). */
export const OG_RESIZE_ABOVE_BYTES = 256 * 1024;
/** Finished cards above this size are re-encoded as a palette PNG, when sharp is available. */
export const OG_COMPACT_ABOVE_BYTES = 300 * 1024;

/** Either side above this and the picture is refused before any decoder sees it. */
export const OG_MEDIA_MAX_SIDE = 4096;
/** Decoded pixels the resizer (sharp) will accept: its work and memory grow with the pixel count. */
export const OG_MEDIA_MAX_PIXELS = OG_MEDIA_MAX_SIDE * OG_MEDIA_MAX_SIDE;
/**
 * Pixels the card renderer may be handed directly. It decodes to raw RGBA in
 * memory (4 bytes a pixel), so this stays small; anything larger is resized
 * first or, when no resizer is available, replaced by the monogram.
 */
export const OG_DIRECT_MAX_PIXELS = 1_000_000;

export type OgImageSize = { width: number; height: number };

function be16(bytes: Uint8Array, at: number): number {
  return (bytes[at] << 8) | bytes[at + 1];
}

function be32(bytes: Uint8Array, at: number): number {
  return bytes[at] * 0x1000000 + ((bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]);
}

function le16(bytes: Uint8Array, at: number): number {
  return bytes[at] | (bytes[at + 1] << 8);
}

function le24(bytes: Uint8Array, at: number): number {
  return bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);
}

function pngSize(bytes: Uint8Array): OgImageSize | null {
  // 8-byte signature, then the IHDR chunk: length, "IHDR", width, height.
  if (bytes.length < 24) return null;
  if (bytes[12] !== 0x49 || bytes[13] !== 0x48 || bytes[14] !== 0x44 || bytes[15] !== 0x52) return null;
  return { width: be32(bytes, 16), height: be32(bytes, 20) };
}

function gifSize(bytes: Uint8Array): OgImageSize | null {
  if (bytes.length < 10) return null;
  return { width: le16(bytes, 6), height: le16(bytes, 8) };
}

function jpegSize(bytes: Uint8Array): OgImageSize | null {
  let at = 2;
  while (at + 3 < bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    // Fill bytes before a marker.
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    // Markers without a length: TEM, restart markers and start of image.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      at += 2;
      continue;
    }
    // End of image or start of scan before any frame header: no size.
    if (marker === 0xd9 || marker === 0xda) return null;
    const length = be16(bytes, at + 2);
    if (length < 2) return null;
    // Start-of-frame markers (C0-CF except DHT C4, JPG C8 and DAC CC) carry the size.
    const frame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (frame) {
      if (at + 9 > bytes.length) return null;
      return { width: be16(bytes, at + 7), height: be16(bytes, at + 5) };
    }
    at += 2 + length;
  }
  return null;
}

function webpSize(bytes: Uint8Array): OgImageSize | null {
  if (bytes.length < 30) return null;
  const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
  if (chunk === "VP8X") return { width: le24(bytes, 24) + 1, height: le24(bytes, 27) + 1 };
  if (chunk === "VP8L") {
    if (bytes[20] !== 0x2f) return null;
    const bits = bytes[21] | (bytes[22] << 8) | (bytes[23] << 16) | ((bytes[24] << 24) >>> 0);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8 ") {
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
    return { width: le16(bytes, 26) & 0x3fff, height: le16(bytes, 28) & 0x3fff };
  }
  return null;
}

/**
 * Pixel size read from the file header, or null when it cannot be read. A
 * small file can still declare a huge canvas (a flat-colour 9000 x 9000 PNG is
 * about 250 KB), so byte size alone says nothing about decoding cost.
 */
export function imageDimensions(bytes: Uint8Array): OgImageSize | null {
  const type = sniffImageType(bytes);
  if (!type) return null;
  const size =
    type === "image/png" ? pngSize(bytes) : type === "image/jpeg" ? jpegSize(bytes) : type === "image/gif" ? gifSize(bytes) : webpSize(bytes);
  if (!size || !Number.isInteger(size.width) || !Number.isInteger(size.height) || size.width <= 0 || size.height <= 0) return null;
  return size;
}

export type OgImagePlan = "direct" | "resize" | "reject";

/**
 * What to do with a fetched picture, decided from its header alone:
 * - "reject": unreadable size or too large to decode safely; draw the monogram.
 * - "direct": small enough, and a format the renderer draws, to embed as it is.
 * - "resize": must go through the resizer first; when there is none, reject.
 */
export function planOgImage(bytes: Uint8Array): OgImagePlan {
  const type = sniffImageType(bytes);
  const size = imageDimensions(bytes);
  if (!type || !size) return "reject";
  const pixels = size.width * size.height;
  if (size.width > OG_MEDIA_MAX_SIDE || size.height > OG_MEDIA_MAX_SIDE || pixels > OG_MEDIA_MAX_PIXELS) return "reject";
  // WebP is an allowed upload format the renderer accepts but draws blank.
  if (type === "image/webp") return "resize";
  return pixels <= OG_DIRECT_MAX_PIXELS && bytes.length <= OG_RESIZE_ABOVE_BYTES ? "direct" : "resize";
}

/** Whether a picture planned for resizing may still be drawn as it is when no resizer is installed. */
export function drawableWithoutResize(bytes: Uint8Array): boolean {
  const type = sniffImageType(bytes);
  const size = imageDimensions(bytes);
  if (!type || !size || type === "image/webp") return false;
  return size.width * size.height <= OG_DIRECT_MAX_PIXELS;
}
