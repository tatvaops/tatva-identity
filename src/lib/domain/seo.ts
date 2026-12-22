import type { Metadata } from "next";
import { product } from "@/lib/config";
import { publicMediaUrl } from "@/lib/media/public-url";
import { SITE_SHORT_NAME, absoluteUrl, siteOrigin } from "@/lib/seo/site";

/** Robots value for pages search engines must not index (demo, missing, link-only records). */
export const NOINDEX_ROBOTS = { index: false, follow: false } as const;

/**
 * Routes that ship a generated 1200x630 link-preview card (opengraph-image.tsx /
 * twitter-image.tsx next to the page). Next.js only uses a file-based image when the
 * page metadata names none, so these routes must not set openGraph/twitter images.
 */
const GENERATED_CARD_ROUTE =
  /^\/(professionals|gig-workers|passport|companies|projects|jobs|gigs|journals|service-brands|product-brands)\/[^/?#]+\/?$/;

export function hasGeneratedSocialCard(path: string): boolean {
  return GENERATED_CARD_ROUTE.test(path);
}

export function entityMetadata({
  title,
  description,
  path,
  image,
  index = true,
  type = "profile",
}: {
  title: string;
  description?: string | null;
  /** Canonical site-relative route, e.g. from personPublicHref or brandPublicHref. */
  path: string;
  image?: string | null;
  /** False for demo records and link-only or closed records. */
  index?: boolean;
  type?: "profile" | "website" | "article";
}): Metadata {
  const url = absoluteUrl(path, siteOrigin());
  const generatedCard = hasGeneratedSocialCard(path);
  // The generated card already shows the real photo or logo; a raw image here would replace it.
  const imageUrl = generatedCard ? null : publicMediaUrl(image);
  const desc = description?.trim() || product.tagline;
  const socialTitle = `${title} · ${SITE_SHORT_NAME}`;
  return {
    title,
    description: desc,
    alternates: { canonical: url },
    ...(index ? {} : { robots: NOINDEX_ROBOTS }),
    openGraph: {
      title: socialTitle,
      description: desc,
      url,
      siteName: product.name,
      type,
      ...(imageUrl ? { images: [{ url: imageUrl }] } : {}),
    },
    twitter: {
      card: imageUrl || generatedCard ? "summary_large_image" : "summary",
      title: socialTitle,
      description: desc,
      ...(imageUrl ? { images: [imageUrl] } : {}),
    },
  };
}

/** Metadata for a record that does not exist or the viewer may not see: generic title, never indexed. */
export function missingRecordMetadata(title: string): Metadata {
  return { title, robots: NOINDEX_ROBOTS };
}
