import { allowedReturnOrigins, vantageForumsOrigin } from "@/lib/domain/forum-env";

export type ForumEntityType = "service_brand" | "product_brand" | "product";
export { allowedReturnOrigins, vantageForumsOrigin };

export type ForumLink = {
  entityType: ForumEntityType;
  entityId: string;
  brandId: string | null;
  productId: string | null;
  forumHubId: string | null;
  forumThreadId: string | null;
  threadSlug: string | null;
  canonicalUrl: string | null;
  status: "pending" | "active" | "failed";
};

const THREAD_SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/i;

/** True when a stored thread URL points at the configured Vantage Forums site over https. */
export function isVantageThreadUrl(url: string | null | undefined, origin: string = vantageForumsOrigin()) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const allowed = new URL(origin);
    return parsed.protocol === "https:" && parsed.origin === allowed.origin && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function isValidThreadSlug(slug: string | null | undefined) {
  return Boolean(slug && THREAD_SLUG.test(slug));
}

/**
 * Where "View discussion" goes for a mapped entity. Only Vantage URLs are ever
 * followed: a stored canonical URL on another host is ignored, so a bad mapping
 * can never turn /forum/go into an open redirect.
 */
export function existingThreadUrl(link: ForumLink | null, origin: string = vantageForumsOrigin()) {
  if (!link) return null;
  if (link.canonicalUrl && isVantageThreadUrl(link.canonicalUrl, origin)) return new URL(link.canonicalUrl).toString();
  if (link.threadSlug && isValidThreadSlug(link.threadSlug)) return `${origin}/forums/${encodeURIComponent(link.threadSlug)}`;
  return null;
}

export function newDiscussionUrl(token: string) {
  return `${vantageForumsOrigin()}/forums/new?context=${encodeURIComponent(token)}`;
}

export function isAllowedReturnUrl(url: string) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    if (parsed.protocol === "http:" && parsed.hostname !== "localhost") return false;
    return allowedReturnOrigins().some((origin) => {
      const allowed = new URL(origin);
      return parsed.origin === allowed.origin;
    });
  } catch {
    return false;
  }
}

export function forumHubKey(entityType: ForumEntityType, entityId: string) {
  return `${entityType}:${entityId}`;
}
