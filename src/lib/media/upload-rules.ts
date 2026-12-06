/**
 * Upload rules shared by the browser (early, friendly errors) and the server
 * (authoritative checks). Pure: no I/O.
 *
 * Files go straight from the browser to Supabase Storage through a short-lived
 * signed upload URL, because Next.js server actions and Vercel functions cannot
 * receive request bodies anywhere near the advertised limits. The server issues
 * the URL only after checking these rules, and checks the stored object again
 * before it is attached to anything.
 */

export const PUBLIC_BUCKET = "identity-public";
export const PRIVATE_BUCKET = "identity-private";

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export const VIDEO_TYPES = ["video/mp4", "video/webm"] as const;
export const DOCUMENT_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;

export const MB = 1024 * 1024;
export const IMAGE_MAX_BYTES = 5 * MB;
export const VIDEO_MAX_BYTES = 50 * MB;
export const DOCUMENT_MAX_BYTES = 10 * MB;

/** What a public upload is for. Decides the rules and what gets updated afterwards. */
export const PUBLIC_KINDS = ["avatar", "cover", "org-logo", "org-cover", "post", "journal", "portfolio", "video", "media"] as const;
export type PublicKind = (typeof PUBLIC_KINDS)[number];

export function isPublicKind(value: unknown): value is PublicKind {
  return typeof value === "string" && (PUBLIC_KINDS as readonly string[]).includes(value);
}

export function isOrganisationKind(kind: PublicKind) {
  return kind === "org-logo" || kind === "org-cover";
}

/** Kinds that accept video. "video" is video only; post / journal / portfolio / media accept either. */
function acceptsVideo(kind: PublicKind) {
  return kind === "video" || kind === "post" || kind === "journal" || kind === "portfolio" || kind === "media";
}

function acceptsImage(kind: PublicKind) {
  return kind !== "video";
}

export function isVideoType(contentType: string) {
  return (VIDEO_TYPES as readonly string[]).includes(contentType);
}

export type UploadCheck = { ok: true } | { ok: false; error: string };

export function checkPublicUpload(kind: PublicKind, contentType: string, size: number): UploadCheck {
  if (!Number.isFinite(size) || size <= 0) return { ok: false, error: "Choose a file first." };
  if (isVideoType(contentType)) {
    if (!acceptsVideo(kind)) return { ok: false, error: "Use a JPEG, PNG or WebP image." };
    if (size > VIDEO_MAX_BYTES) return { ok: false, error: "Keep videos under 50 MB." };
    return { ok: true };
  }
  if ((IMAGE_TYPES as readonly string[]).includes(contentType) && acceptsImage(kind)) {
    if (size > IMAGE_MAX_BYTES) return { ok: false, error: "Keep images under 5 MB." };
    return { ok: true };
  }
  return {
    ok: false,
    error: kind === "video" ? "Use an MP4 or WebM video." : "Use a JPEG, PNG or WebP image, or an MP4 or WebM video where allowed.",
  };
}

export function checkDocumentUpload(contentType: string, size: number): UploadCheck {
  if (!Number.isFinite(size) || size <= 0) return { ok: false, error: "Choose a file first." };
  if (!(DOCUMENT_TYPES as readonly string[]).includes(contentType)) return { ok: false, error: "Use a JPEG, PNG, WebP or PDF." };
  if (size > DOCUMENT_MAX_BYTES) return { ok: false, error: "Keep files under 10 MB." };
  return { ok: true };
}

export function extensionFor(contentType: string) {
  switch (contentType) {
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    case "application/pdf":
      return "pdf";
    case "video/webm":
      return "webm";
    case "video/mp4":
      return "mp4";
    default:
      return "jpg";
  }
}

/** Storage object paths always start with the uploader's id (the storage policies require it). */
export function publicObjectPath(userId: string, kind: PublicKind, contentType: string, stamp: string) {
  return `${userId}/${kind}-${stamp}.${extensionFor(contentType)}`;
}

export function documentObjectPath(userId: string, contentType: string, stamp: string) {
  return `${userId}/documents/${stamp}.${extensionFor(contentType)}`;
}

/** Is this a path the given user may finish (their own folder, our naming scheme, no traversal)? */
export function isOwnObjectPath(userId: string, path: string, kind: "public" | "document") {
  const escaped = userId.replace(/[^a-f0-9-]/gi, "");
  if (escaped !== userId) return false;
  const pattern =
    kind === "public"
      ? new RegExp(`^${escaped}/(?:${PUBLIC_KINDS.join("|")})-[a-z0-9]{6,40}\\.(?:jpg|png|webp|gif|mp4|webm)$`)
      : new RegExp(`^${escaped}/documents/[a-z0-9]{6,40}\\.(?:jpg|png|webp|pdf)$`);
  return pattern.test(path);
}

/**
 * A storage path an operator may reference (for media already in the public
 * bucket): relative, plain characters, no "." or ".." segments.
 */
export function isSafeStoragePath(value: string) {
  if (!/^[a-zA-Z0-9_-][a-zA-Z0-9/_.-]{0,400}$/.test(value)) return false;
  return value.split("/").every((segment) => segment !== "" && segment !== "." && segment !== "..");
}

/** Do the stored object's real type and size still satisfy the rules for this upload? */
export function storedObjectAcceptable(
  expected: { contentType: string; size: number },
  stored: { contentType?: string | null; size?: number | null },
) {
  if (!stored.size || stored.size > expected.size + 1024) return false;
  if (stored.contentType && stored.contentType.split(";")[0].trim() !== expected.contentType) return false;
  return true;
}
