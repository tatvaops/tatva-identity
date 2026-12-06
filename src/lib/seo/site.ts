import { appOrigin } from "@/lib/domain/forum-env";

/** Short brand used in page titles, the web manifest and OpenGraph titles. */
export const SITE_SHORT_NAME = "IDENTITI";

export const TITLE_TEMPLATE = `%s · ${SITE_SHORT_NAME}`;

export const FALLBACK_ORIGIN = "https://tatva-identity-dev.vercel.app";

/**
 * The absolute origin canonical, OpenGraph and sitemap URLs resolve against:
 * NEXT_PUBLIC_APP_ORIGIN, or the development deployment when unset or invalid.
 */
export function siteOrigin(raw: string = appOrigin()): string {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return FALLBACK_ORIGIN;
    return url.origin;
  } catch {
    return FALLBACK_ORIGIN;
  }
}

export function metadataBase(raw?: string): URL {
  return new URL(siteOrigin(raw));
}

/** Join a site-relative path onto the origin. */
export function absoluteUrl(path: string, origin: string = siteOrigin()): string {
  const normalised = path.startsWith("/") ? path : `/${path}`;
  return `${origin.replace(/\/$/, "")}${normalised}`;
}
