import { DEMO_LABEL } from "@/lib/domain/demo";
import {
  badgeAccessibleLabel,
  badgeCompactStatus,
  badgeStatusLine,
  type EmbedSubject,
} from "@/lib/embed/subject";

/**
 * The "on IDENTITI" badge as a standalone SVG string.
 *
 * It is loaded through <img> on other people's sites, so it cannot use web
 * fonts, scripts or external resources: system font stacks only, and widths are
 * estimated from character counts. Every dynamic string goes through escapeXml.
 */

export type BadgeTheme = "light" | "dark";
export type BadgeSize = "md" | "sm";
export type BadgeOptions = { theme?: BadgeTheme; size?: BadgeSize };

export function parseBadgeTheme(raw: string | null | undefined): BadgeTheme {
  return raw === "dark" ? "dark" : "light";
}

export function parseBadgeSize(raw: string | null | undefined): BadgeSize {
  return raw === "sm" ? "sm" : "md";
}

/** Escape text for XML content and attribute values; drop characters XML 1.0 forbids. */
export function escapeXml(value: string): string {
  return value
    .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Cut by code points (never inside a surrogate pair) and add an ellipsis. */
export function truncateText(value: string, max: number): string {
  const points = [...value.replace(/\s+/g, " ").trim()];
  if (points.length <= max) return points.join("");
  return `${points.slice(0, Math.max(1, max - 1)).join("").trimEnd()}…`;
}

/** Deliberately generous width estimate so text never runs past the frame. */
export function estimateTextWidth(text: string, fontSize: number, letterSpacing = 0): number {
  let units = 0;
  for (const char of text) {
    if (char === " ") units += 0.32;
    else if (/[ilI.,:;'|!·]/.test(char)) units += 0.34;
    else if (/[mwMW@]/.test(char)) units += 0.92;
    else if (/[A-Z0-9]/.test(char)) units += 0.7;
    else if (/[a-z]/.test(char)) units += 0.58;
    else units += 0.95; // non-Latin scripts and symbols
  }
  return Math.ceil(units * fontSize + [...text].length * letterSpacing);
}

/**
 * Width of sans UI text. Regular and medium weights run narrower than the
 * serif name the estimate is tuned for; semibold and bold do not, and wide
 * fallback fonts need the full estimate.
 */
function sansWidth(text: string, fontSize: number, weight = 500): number {
  return Math.ceil(estimateTextWidth(text, fontSize) * (weight >= 600 ? 1 : 0.92));
}

/**
 * Pin a short fixed label to its estimated width (spacing only, glyphs are not
 * stretched), so whatever is positioned after it cannot be overprinted when a
 * host falls back to a wider font.
 */
function pinned(width: number): string {
  return `textLength="${width}" lengthAdjust="spacing"`;
}

// Liberation Sans and Noto Sans keep Linux hosts off the much wider DejaVu Sans default.
const SANS =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Liberation Sans', 'Noto Sans', sans-serif";
const SERIF = "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, 'Times New Roman', serif";

const PALETTE: Record<
  BadgeTheme,
  { bg: string; border: string; name: string; muted: string; brand: string; verify: string; demoBg: string; demoText: string }
> = {
  light: {
    bg: "#ffffff",
    border: "#d9dce6",
    name: "#0b1224",
    muted: "#4b5563",
    brand: "#1f35d8",
    verify: "#0f7a56",
    demoBg: "#fff1ec",
    demoText: "#9a3412",
  },
  dark: {
    bg: "#0b1224",
    border: "#2a3354",
    name: "#ffffff",
    muted: "#aab2c8",
    brand: "#9aa8ff",
    verify: "#5fd4a8",
    demoBg: "#3b2417",
    demoText: "#ffc9a8",
  },
};

/** Passport-card mark on the brand plate, drawn in a 40 by 40 box. No seal: the mark itself claims nothing. */
function mark(x: number, y: number, size: number, gradientId: string): string {
  const scale = size / 40;
  return (
    `<g transform="translate(${x} ${y}) scale(${scale})">` +
    `<rect width="40" height="40" rx="9" fill="url(#${gradientId})"/>` +
    `<rect x="11.75" y="8.75" width="16.5" height="22.5" rx="2.75" fill="none" stroke="#ffffff" stroke-width="1.65"/>` +
    `<rect x="14.25" y="11.5" width="6.5" height="7.25" rx="1.4" fill="#ffffff"/>` +
    `<path d="M22.75 12.85h3M22.75 15.6h2.4M14.25 21.85h11.5M14.25 24.85h9.2M14.25 27.85h7" stroke="#ffffff" stroke-width="1.35" stroke-linecap="round"/>` +
    `</g>`
  );
}

function gradient(id: string): string {
  return (
    `<linearGradient id="${id}" x1="6" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">` +
    `<stop stop-color="#3b52f0"/><stop offset="0.55" stop-color="#1f35d8"/><stop offset="1" stop-color="#1526b0"/>` +
    `</linearGradient>`
  );
}

/** Small tick drawn only next to true verifications. Box is 10 by 10 at (x, y). */
function tick(x: number, y: number, colour: string): string {
  return (
    `<g transform="translate(${x} ${y})">` +
    `<circle cx="5" cy="5" r="5" fill="${colour}"/>` +
    `<path d="M2.7 5.2l1.6 1.6 3-3.4" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>` +
    `</g>`
  );
}

type BadgeSubject = Pick<EmbedSubject, "name" | "verifications" | "demo">;

function open(width: number, height: number, label: string, gradientId: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(label)}">` +
    `<title>${escapeXml(label)}</title>` +
    `<defs>${gradient(gradientId)}</defs>`
  );
}

function renderMedium(subject: BadgeSubject, theme: BadgeTheme): string {
  const c = PALETTE[theme];
  const verified = subject.verifications.length > 0;
  const name = truncateText(subject.name, 36);
  const status = truncateText(badgeStatusLine(subject.verifications), 72);
  const height = 64;
  const textX = 62;
  const eyebrow = "IDENTITI";
  const eyebrowWidth = estimateTextWidth(eyebrow, 9.5, 1.8);
  const demoTextWidth = estimateTextWidth(DEMO_LABEL.toUpperCase(), 8.5, 0.8);
  const demoWidth = demoTextWidth + 12;
  const statusWeight = verified ? 600 : 500;
  const statusX = verified ? textX + 14 : textX;
  const content = Math.max(
    estimateTextWidth(name, 15),
    statusX - textX + sansWidth(status, 11, statusWeight),
    eyebrowWidth + (subject.demo ? 8 + demoWidth : 0),
  );
  const width = Math.max(190, textX + content + 16);
  const parts = [
    open(width, height, badgeAccessibleLabel(subject), "identiti-plate"),
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="${c.bg}" stroke="${c.border}"/>`,
    mark(14, 14, 36, "identiti-plate"),
    `<text x="${textX}" y="22" font-family="${SANS}" font-size="9.5" font-weight="700" letter-spacing="1.8" ${pinned(eyebrowWidth)} fill="${c.brand}">${eyebrow}</text>`,
  ];
  if (subject.demo) {
    const demoX = textX + eyebrowWidth + 8;
    parts.push(
      `<rect x="${demoX}" y="12.5" width="${demoWidth}" height="13" rx="6.5" fill="${c.demoBg}"/>`,
      `<text x="${demoX + 6}" y="22" font-family="${SANS}" font-size="8.5" font-weight="700" letter-spacing="0.8" ${pinned(demoTextWidth)} fill="${c.demoText}">${escapeXml(DEMO_LABEL.toUpperCase())}</text>`,
    );
  }
  parts.push(
    `<text x="${textX}" y="39.5" font-family="${SERIF}" font-size="15" font-weight="600" fill="${c.name}">${escapeXml(name)}</text>`,
  );
  if (verified) parts.push(tick(textX, 45, c.verify));
  parts.push(
    `<text x="${statusX}" y="54" font-family="${SANS}" font-size="11" font-weight="${statusWeight}" fill="${verified ? c.verify : c.muted}">${escapeXml(status)}</text>`,
    `</svg>`,
  );
  return parts.join("");
}

/**
 * One line: mark, IDENTITI, Demo pill, then the name and status.
 *
 * Only the two fixed labels sit at computed positions, and both are pinned to
 * their width. The name, tick and status are one flowing <text>, so the browser
 * places each after the real end of the one before it: a wider fallback font
 * can never print the name over the tick or the status. The Demo pill comes
 * before the flowing text so it is never the part that runs out of room.
 */
function renderSmall(subject: BadgeSubject, theme: BadgeTheme): string {
  const c = PALETTE[theme];
  const verified = subject.verifications.length > 0;
  const name = truncateText(subject.name, 28);
  const status = badgeCompactStatus(subject.verifications);
  const height = 28;
  const size = 11;
  const gap = 7;
  let x = 28;
  const parts: string[] = [];
  const brand = "IDENTITI";
  const brandWidth = estimateTextWidth(brand, 9, 1.4);
  parts.push(
    `<text x="${x}" y="18" font-family="${SANS}" font-size="9" font-weight="700" letter-spacing="1.4" ${pinned(brandWidth)} fill="${c.brand}">${brand}</text>`,
  );
  x += brandWidth + gap;
  if (subject.demo) {
    const label = DEMO_LABEL.toUpperCase();
    const labelWidth = estimateTextWidth(label, 8, 0.8);
    const demoWidth = labelWidth + 10;
    parts.push(
      `<rect x="${x - 2}" y="8" width="${demoWidth}" height="12" rx="6" fill="${c.demoBg}"/>`,
      `<text x="${x + 3}" y="17" font-family="${SANS}" font-size="8" font-weight="700" letter-spacing="0.8" ${pinned(labelWidth)} fill="${c.demoText}">${escapeXml(label)}</text>`,
    );
    x += demoWidth + gap;
  }
  parts.push(`<rect x="${x - 4}" y="8" width="1" height="12" fill="${c.border}"/>`);
  x += 3;
  const tickGlyph = "\u2713";
  const statusColour = verified ? c.verify : c.muted;
  parts.push(
    `<text x="${x}" y="18" font-family="${SANS}" font-size="${size}">` +
      `<tspan font-weight="600" fill="${c.name}">${escapeXml(name)}</tspan>` +
      (verified ? `<tspan dx="${gap}" font-weight="700" fill="${c.verify}">${tickGlyph}</tspan>` : "") +
      `<tspan dx="${verified ? 3 : gap}" font-weight="500" fill="${statusColour}">${escapeXml(status)}</tspan>` +
      `</text>`,
  );
  x += sansWidth(name, size, 600) + gap + (verified ? sansWidth(tickGlyph, size, 700) + 3 : 0) + sansWidth(status, size);
  // Extra room on the right: the flowing text is the only part whose real width is unknown.
  const width = x + 14;
  return [
    open(width, height, badgeAccessibleLabel(subject), "identiti-plate-sm"),
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="7" fill="${c.bg}" stroke="${c.border}"/>`,
    mark(6, 6, 16, "identiti-plate-sm"),
    ...parts,
    `</svg>`,
  ].join("");
}

export function renderBadgeSvg(subject: BadgeSubject, options: BadgeOptions = {}): string {
  const theme = options.theme ?? "light";
  return options.size === "sm" ? renderSmall(subject, theme) : renderMedium(subject, theme);
}

/**
 * Badge caching. A badge states verification on other people's sites, so a
 * revoked flag or a hidden record must stop showing quickly: browsers reuse a
 * copy for one minute, shared caches for five, and a stale copy may be served
 * for at most one more minute while it is refreshed. After that a cache has to
 * ask again, so the worst case is about seven minutes however rarely the host
 * page is viewed. No stale-if-error: an outage must not extend an old claim.
 */
export const BADGE_CACHE_CONTROL = "public, max-age=60, s-maxage=300, stale-while-revalidate=60";

export const BADGE_CONTENT_TYPE = "image/svg+xml; charset=utf-8";
