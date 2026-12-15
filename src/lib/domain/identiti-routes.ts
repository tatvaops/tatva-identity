import type { OccupationMode } from "@/lib/types/identity";
import type { ForumEntityType } from "@/lib/domain/forum";
import { appOrigin } from "@/lib/domain/forum-env";
export { appOrigin };

export function isGigOccupation(occupationMode?: OccupationMode | string | null) {
  return occupationMode === "blue_collar" || occupationMode === "contractor";
}

export function personPublicHref(handle: string, occupationMode?: OccupationMode | string | null) {
  return isGigOccupation(occupationMode) ? `/gig-workers/${handle}` : `/professionals/${handle}`;
}

export function personMessageHref(profileId: string, signedIn: boolean, nextPath: string) {
  if (signedIn) return `/messages?person=${profileId}`;
  return `/auth/sign-in?next=${encodeURIComponent(nextPath)}`;
}

export function brandPublicHref(kind: "service_brand" | "product_brand" | "other", slug: string) {
  if (kind === "service_brand") return `/service-brands/${slug}`;
  if (kind === "product_brand") return `/product-brands/${slug}`;
  return `/companies/${slug}`;
}

/**
 * When a brand URL does not match the record's kind, the path of the page that
 * should show it. Null when this URL is already the right one.
 */
export function canonicalBrandPath(
  requested: "service_brand" | "product_brand",
  actual: "service_brand" | "product_brand" | "other",
  slug: string,
) {
  if (actual === requested) return null;
  return brandPublicHref(actual, slug);
}

export function isForumEntityType(value: string): value is ForumEntityType {
  return value === "service_brand" || value === "product_brand" || value === "product";
}

