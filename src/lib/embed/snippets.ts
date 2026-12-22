import { brandPublicHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { absoluteUrl, siteOrigin } from "@/lib/seo/site";

/**
 * Copyable embed code for the "on IDENTITI" badge and the passport card.
 *
 * Pure: give it who the badge is for and it returns the URLs and HTML. The
 * passport and organisation workspaces use this for their "Get your badge"
 * panel; docs/embed-badges.md describes the URLs.
 *
 * The snippets never claim verification themselves. The alt text is neutral
 * ("<name> on IDENTITI"); what is verified is drawn by the badge from live data.
 */

export type EmbedTheme = "light" | "dark";
export type EmbedBadgeSize = "md" | "sm";

export type EmbedTarget =
  | {
      kind: "person";
      handle: string;
      name: string;
      /** Decides between /professionals/<handle> and /gig-workers/<handle>. */
      occupationMode?: string | null;
    }
  | {
      kind: "company";
      slug: string;
      name: string;
      /** Decides between /service-brands, /product-brands and /companies. Defaults to /companies. */
      passportKind?: "service_brand" | "product_brand" | "other" | null;
    };

export type EmbedSnippetOptions = {
  /** Absolute site origin. Defaults to NEXT_PUBLIC_APP_ORIGIN through siteOrigin(). */
  origin?: string;
  theme?: EmbedTheme;
  /** Badge size only; the card has one size. */
  size?: EmbedBadgeSize;
};

/** Rendered badge heights in CSS pixels; the width follows the text. */
export const BADGE_HEIGHT: Record<EmbedBadgeSize, number> = { md: 64, sm: 28 };

/**
 * Suggested iframe box for the card. The card fills whatever box it is given.
 * 204px leaves room for two full rows of verification chips under a three-line header.
 */
export const EMBED_CARD_SIZE = { width: 380, height: 204 } as const;

export type EmbedSnippets = {
  /** Canonical public page the badge and card link to. */
  profileUrl: string;
  /** SVG badge image URL. */
  badgeUrl: string;
  /** Card page URL for the iframe. */
  embedUrl: string;
  /** <a><img></a> for a website. */
  badgeHtml: string;
  /** The same badge for a README or any Markdown page. */
  badgeMarkdown: string;
  /** <iframe> for the card. */
  iframeHtml: string;
  /** Neutral alt text used by the badge snippets. */
  altText: string;
};

function targetKey(target: EmbedTarget): string {
  return encodeURIComponent((target.kind === "person" ? target.handle : target.slug).trim());
}

function query(options: Pick<EmbedSnippetOptions, "theme" | "size">, withSize: boolean): string {
  const params: string[] = [];
  if (options.theme === "dark") params.push("theme=dark");
  if (withSize && options.size === "sm") params.push("size=sm");
  return params.length > 0 ? `?${params.join("&")}` : "";
}

/**
 * Site-relative SVG badge path, e.g. /badge/person/asha.svg?theme=dark&size=sm.
 *
 * The ".svg" suffix matters: the session proxy skips image paths, so a badge
 * preview shown to a signed-in member (including one who has not finished
 * onboarding) is served as the image rather than redirected.
 */
export function badgePath(target: EmbedTarget, options: Pick<EmbedSnippetOptions, "theme" | "size"> = {}): string {
  return `/badge/${target.kind}/${targetKey(target)}.svg${query(options, true)}`;
}

/** Site-relative card path for the iframe, e.g. /embed/company/acme. */
export function embedPath(target: EmbedTarget, options: Pick<EmbedSnippetOptions, "theme"> = {}): string {
  return `/embed/${target.kind}/${targetKey(target)}${query(options, false)}`;
}

/** Site-relative canonical public page. */
export function embedProfilePath(target: EmbedTarget): string {
  return target.kind === "person"
    ? personPublicHref(targetKey(target), target.occupationMode)
    : brandPublicHref(target.passportKind ?? "other", targetKey(target));
}

export function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeMarkdownText(value: string): string {
  return value.replace(/[\\[\]]/g, "\\$&");
}

function displayName(target: EmbedTarget): string {
  return target.name.replace(/\s+/g, " ").trim() || (target.kind === "person" ? target.handle : target.slug);
}

export function buildEmbedSnippets(target: EmbedTarget, options: EmbedSnippetOptions = {}): EmbedSnippets {
  const origin = siteOrigin(options.origin);
  const size: EmbedBadgeSize = options.size === "sm" ? "sm" : "md";
  const profileUrl = absoluteUrl(embedProfilePath(target), origin);
  const badgeUrl = absoluteUrl(badgePath(target, options), origin);
  const embedUrl = absoluteUrl(embedPath(target, options), origin);
  const altText = `${displayName(target)} on IDENTITI`;
  const attr = escapeHtmlAttribute;

  const badgeHtml =
    `<a href="${attr(profileUrl)}" target="_blank" rel="noopener">` +
    `<img src="${attr(badgeUrl)}" alt="${attr(altText)}" height="${BADGE_HEIGHT[size]}" style="border:0" loading="lazy">` +
    `</a>`;

  const badgeMarkdown = `[![${escapeMarkdownText(altText)}](${badgeUrl})](${profileUrl})`;

  const iframeHtml =
    `<iframe src="${attr(embedUrl)}" title="${attr(altText)}" ` +
    `width="${EMBED_CARD_SIZE.width}" height="${EMBED_CARD_SIZE.height}" ` +
    `style="border:0;max-width:100%" loading="lazy"></iframe>`;

  return { profileUrl, badgeUrl, embedUrl, badgeHtml, badgeMarkdown, iframeHtml, altText };
}
