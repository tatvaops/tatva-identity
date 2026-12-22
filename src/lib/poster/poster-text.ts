import { initialsFromName, titleInitials } from "@/lib/domain/passport-strength";

/**
 * Pure helpers for the downloadable share posters (WhatsApp Status and social
 * posts): text cleaning and fitting, verification chips, download filenames,
 * canonical URLs and the image host allow-list.
 *
 * The posters are drawn with the single font bundled with next/og. A character
 * that font cannot draw would make the renderer fetch a fallback font at
 * request time, so every string is first reduced to what the font covers.
 */

/* ------------------------------------------------------------------ format */

export type PosterFormat = "story" | "square";

export const POSTER_SIZES: Record<PosterFormat, { width: number; height: number }> = {
  /** 9:16, the WhatsApp / Instagram Status canvas. */
  story: { width: 1080, height: 1920 },
  /** 1:1, for feed posts and group chats. */
  square: { width: 1080, height: 1080 },
};

/** `?format=square` selects the square poster; anything else is the story poster. */
export function parsePosterFormat(value: string | null | undefined): PosterFormat {
  return value?.trim().toLowerCase() === "square" ? "square" : "story";
}

/** `?download=1` (also "true" or "yes") asks for an attachment. */
export function wantsDownload(value: string | null | undefined): boolean {
  const flag = value?.trim().toLowerCase();
  return flag === "1" || flag === "true" || flag === "yes";
}

/* -------------------------------------------------------------------- text */

/**
 * What the bundled font (Geist) can draw: Basic Latin, Latin-1, Latin
 * Extended-A, and the dashes, quotes, bullets, currency signs and arrows the
 * posters meet (rupee and euro signs included).
 *
 * Indian scripts are left out on purpose. The poster renderer places glyphs
 * one by one and cannot shape Devanagari, Tamil, Telugu, Kannada, Bengali or
 * Gujarati (vowel signs land on the wrong side, conjuncts fall apart), so even
 * with the right font the text would be printed misspelt. Until the renderer
 * can shape them, such text is left off the poster rather than drawn wrongly;
 * the QR code always opens the full listing.
 */
const DRAWABLE =
  " -~\\u00a1-\\u00ac\\u00ae-\\u0113\\u0116-\\u012b\\u012e-\\u0137\\u0139-\\u013e\\u0141-\\u0148\\u014a-\\u014d\\u0150-\\u017e" +
  "\\u2013\\u2014\\u2018-\\u201a\\u201c-\\u201e\\u2022\\u2026\\u20ac\\u20b9\\u2190-\\u2193\\u2212";
const UNSUPPORTED = new RegExp(`[^${DRAWABLE}]`, "gu");
const HAS_UNSUPPORTED = new RegExp(`[^${DRAWABLE}]`, "u");
/** Decoration whose removal changes no meaning: emoji, variation selectors, joiners, soft hyphens, marks. */
const DECORATION = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{1F1E6}-\u{1F1FF}\ufe0e\ufe0f\u200b-\u200d\u2060\u00ad\ufeff\u20e3]/gu;

function normalisePosterText(value: string): string {
  return value
    .normalize("NFC")
    .replace(/[\u00a0\s]+/g, " ")
    .replace(/[\u00b7]/g, "-")
    .trim();
}

/** Tidy what a removed word leaves behind: empty brackets, doubled or dangling separators. */
function tidyAfterRemoval(text: string): string {
  let out = text;
  for (let pass = 0; pass < 3; pass += 1) {
    out = out
      .replace(/\(\s*[\s,;:\/|\-\u2013\u2014]*\)|\[\s*[\s,;:\/|\-\u2013\u2014]*\]|\{\s*[\s,;:\/|\-\u2013\u2014]*\}/g, " ")
      .replace(/\s+([,;:])/g, "$1")
      .replace(/([\/|\-\u2013\u2014,;:])(\s*[\/|\-\u2013\u2014,;:])+/g, "$1")
      .replace(/\s+/g, " ")
      .replace(/^[\s,;:\/|\-\u2013\u2014.]+/, "")
      .replace(/[\s,;:\/|\-\u2013\u2014(\[{]+$/, "");
  }
  return out.trim();
}

/**
 * One line of drawable text: control characters, emoji and scripts the
 * renderer cannot shape are removed, and the punctuation that surrounded a
 * removed word is tidied ("Mason (...) - ..." becomes "Mason"). Text that was
 * drawable to begin with is returned as written.
 */
export function posterSafeText(value: string | null | undefined): string {
  if (typeof value !== "string" || !value) return "";
  const text = normalisePosterText(value);
  const kept = text.replace(UNSUPPORTED, "");
  if (kept === text) return text;
  return tidyAfterRemoval(kept.replace(/\s+/g, " ").trim());
}

/** Whether drawing the text would leave out anything that carries meaning (emoji and invisible marks do not count). */
export function posterTextIsLossy(value: string | null | undefined): boolean {
  if (typeof value !== "string" || !value) return false;
  const text = normalisePosterText(value).replace(DECORATION, "");
  return HAS_UNSUPPORTED.test(text);
}

/**
 * The text only when all of it can be drawn, otherwise "". For values that
 * must never be altered, such as stated pay: the row is left out rather than
 * printed with a part missing.
 */
export function posterExactText(value: string | null | undefined): string {
  return posterTextIsLossy(value) ? "" : posterSafeText(value);
}

/** Whether a poster can show this text at all (a title wholly in a script the renderer cannot shape cannot be shown). */
export function posterCanDraw(value: string | null | undefined): boolean {
  return posterSafeText(value) !== "";
}

/** Cut at a word boundary where one is near, and mark the cut with an ellipsis. */
export function truncatePosterText(value: string | null | undefined, max: number): string {
  const text = posterSafeText(value);
  if (max <= 0) return "";
  if (text.length <= max) return text;
  if (max === 1) return "\u2026";
  const hard = text.slice(0, max - 1);
  const lastSpace = hard.lastIndexOf(" ");
  const cut = lastSpace >= Math.floor(max * 0.6) ? hard.slice(0, lastSpace) : hard;
  return `${cut.replace(/[\s,;:.\-\u2013\u2014]+$/, "")}\u2026`;
}

/* ------------------------------------------------------------------- width */

/**
 * Advance widths of the bundled font for U+0020 to U+007E, in thousandths of
 * the font size (read from the font's own metrics). Capitals are far wider
 * than lower-case letters, so widths are added up per character instead of
 * assuming an average.
 */
const ASCII_ADVANCE: readonly number[] = [
  250, 213, 346, 478, 629, 802, 620, 178, 274, 274, 430, 558, 201, 419, 201, 480, 663, 384, 619, 613, 615, 626, 593, 524, 604,
  593, 297, 297, 544, 540, 544, 559, 906, 668, 680, 703, 694, 603, 590, 700, 713, 270, 597, 640, 580, 877, 743, 739, 650, 733,
  672, 640, 552, 689, 667, 945, 606, 576, 544, 347, 455, 347, 426, 557, 248, 551, 595, 546, 595, 561, 395, 594, 581, 244, 260,
  590, 267, 877, 581, 573, 595, 595, 379, 520, 392, 575, 536, 819, 585, 537, 537, 389, 264, 389, 523,
];
const OTHER_ADVANCE: Record<string, number> = {
  "\u2013": 591,
  "\u2014": 907,
  "\u2018": 203,
  "\u2019": 203,
  "\u201a": 203,
  "\u201c": 368,
  "\u201d": 368,
  "\u201e": 368,
  "\u2022": 312,
  "\u2026": 571,
  "\u20ac": 680,
  "\u20b9": 680,
  "\u2190": 800,
  "\u2191": 800,
  "\u2192": 800,
  "\u2193": 800,
  "\u2212": 558,
};
/** Widest plausible glyph, used for anything without a known width, so estimates err towards fitting. */
const UNKNOWN_ADVANCE = 950;
/** Estimates are padded a little: kerning and rounding must never push a line over its box. */
const WIDTH_SAFETY = 1.03;

function advanceOf(char: string): number {
  const code = char.codePointAt(0) ?? 0;
  if (code >= 0x20 && code <= 0x7e) return ASCII_ADVANCE[code - 0x20]!;
  const known = OTHER_ADVANCE[char];
  if (known) return known;
  // An accented letter is as wide as its base letter.
  const base = char.normalize("NFD").codePointAt(0) ?? 0;
  if (base >= 0x20 && base <= 0x7e && base !== code) return ASCII_ADVANCE[base - 0x20]!;
  return UNKNOWN_ADVANCE;
}

/** Width in pixels of one line of text at a font size, padded slightly. The text is measured as given. */
export function posterTextWidth(text: string, fontSize: number, letterSpacing = 0): number {
  if (!text || fontSize <= 0) return 0;
  let units = 0;
  let count = 0;
  for (const char of text) {
    units += advanceOf(char);
    count += 1;
  }
  return (units / 1000) * fontSize * WIDTH_SAFETY + Math.max(0, letterSpacing) * count;
}

/** The longest beginning of an over-long word that fits the width (at least one character). */
function headThatFits(word: string, fontSize: number, maxWidth: number): string {
  const chars = [...word];
  let end = chars.length;
  while (end > 1 && posterTextWidth(chars.slice(0, end).join(""), fontSize) > maxWidth) end -= 1;
  return chars.slice(0, end).join("");
}

/**
 * The text as the lines it needs at this size and width: wrapped at spaces,
 * with a word wider than the line broken across lines. The poster prints these
 * lines one by one, so the count is exact, not an estimate of someone else's
 * wrapping.
 */
export function wrapPosterText(value: string | null | undefined, fontSize: number, maxWidth: number): string[] {
  const words = posterSafeText(value).split(" ").filter(Boolean);
  if (words.length === 0 || fontSize <= 0 || maxWidth <= 0) return [];
  const lines: string[] = [];
  let line = "";
  for (const original of words) {
    let word = original;
    const joined = line ? `${line} ${word}` : word;
    if (posterTextWidth(joined, fontSize) <= maxWidth) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    while (posterTextWidth(word, fontSize) > maxWidth && [...word].length > 1) {
      const head = headThatFits(word, fontSize, maxWidth);
      lines.push(head);
      word = word.slice(head.length);
    }
    line = word;
  }
  if (line) lines.push(line);
  return lines;
}

/** Lines the text needs at this size and width. */
export function estimateLines(value: string | null | undefined, fontSize: number, maxWidth: number): number {
  return wrapPosterText(value, fontSize, maxWidth).length;
}

/** One line no wider than `maxWidth`: the text itself, or its beginning with an ellipsis, cut at a word where one is near. */
export function truncateToWidth(value: string | null | undefined, fontSize: number, maxWidth: number): string {
  const text = posterSafeText(value);
  if (!text || fontSize <= 0 || maxWidth <= 0) return "";
  if (posterTextWidth(text, fontSize) <= maxWidth) return text;
  const chars = [...text];
  let end = chars.length - 1;
  while (end > 0 && posterTextWidth(`${chars.slice(0, end).join("")}\u2026`, fontSize) > maxWidth) end -= 1;
  if (end <= 0) return "\u2026";
  const hard = chars.slice(0, end).join("");
  const lastSpace = hard.lastIndexOf(" ");
  // Keep a whole word when the cut falls inside one and little is lost by stepping back.
  const midWord = chars[end] !== " " && !hard.endsWith(" ");
  const cut = midWord && lastSpace >= Math.floor(hard.length * 0.6) ? hard.slice(0, lastSpace) : hard;
  return `${cut.replace(/[\s,;:.\/|(\[\-\u2013\u2014]+$/, "")}\u2026`;
}

export type FittedText = {
  /** The printed text (cut with an ellipsis when it fits at no size). */
  text: string;
  fontSize: number;
  /** Number of lines; never more than `maxLines`. */
  lines: number;
  /** The lines themselves, each no wider than `maxWidth`. */
  rows: string[];
};

/**
 * The largest of `sizes` at which the text fits `maxLines` lines of `maxWidth`
 * (and, when `maxHeight` is given, that many pixels at `lineHeight` times the
 * font size). When it fits at none, the smallest size is used and the text is
 * cut with an ellipsis, so a poster never overflows its frame. Widths are
 * measured per character, so capitals are budgeted at their real width.
 */
export function fitPosterText(
  value: string | null | undefined,
  options: { maxWidth: number; maxLines: number; sizes: readonly number[]; maxHeight?: number; lineHeight?: number },
): FittedText {
  const text = posterSafeText(value);
  const sizes = [...options.sizes].filter((size) => size > 0).sort((a, b) => b - a);
  if (!text || sizes.length === 0 || options.maxLines <= 0) return { text: "", fontSize: sizes[0] ?? 0, lines: 0, rows: [] };
  const lineHeight = options.lineHeight ?? 1.1;
  const linesAllowed = (fontSize: number) => {
    if (options.maxHeight === undefined) return options.maxLines;
    return Math.min(options.maxLines, Math.floor(options.maxHeight / posterLineHeight(fontSize, lineHeight)));
  };
  for (const fontSize of sizes) {
    const rows = wrapPosterText(text, fontSize, options.maxWidth);
    if (rows.length <= linesAllowed(fontSize)) return { text, fontSize, lines: rows.length, rows };
  }
  const fontSize = sizes[sizes.length - 1]!;
  const allowed = Math.max(1, linesAllowed(fontSize));
  const wrapped = wrapPosterText(text, fontSize, options.maxWidth);
  const rows = wrapped.slice(0, allowed - 1);
  rows.push(truncateToWidth(wrapped.slice(allowed - 1).join(" "), fontSize, options.maxWidth));
  return { text: rows.join(" "), fontSize, lines: rows.length, rows };
}

/** Height in whole pixels of one printed line. */
export function posterLineHeight(fontSize: number, lineHeight: number): number {
  return Math.round(fontSize * lineHeight);
}

/**
 * Arrange items of known widths into rows no wider than `maxWidth`, in order.
 * Returns the index lists of each row (used for the verification chips, so
 * the number of rows is known before drawing).
 */
export function packRows(widths: readonly number[], maxWidth: number, gap: number): number[][] {
  const rows: number[][] = [];
  let used = 0;
  widths.forEach((width, index) => {
    const row = rows[rows.length - 1];
    if (row && used + gap + width <= maxWidth) {
      row.push(index);
      used += gap + width;
    } else {
      rows.push([index]);
      used = width;
    }
  });
  return rows;
}

/**
 * Up to two initials for the monogram drawn when a record has no usable image.
 * The same letters as the tile on the public page, so a poster and its page
 * never show different monograms for one record:
 * - an organisation takes the first letters of its first two words (titleInitials);
 * - a person takes the first letters of the first and last name (initialsFromName).
 * A single word gives its first two letters in both cases.
 */
export function posterMonogram(name: string | null | undefined, kind: "organisation" | "person" = "organisation", fallback = "I"): string {
  const text = posterSafeText(name);
  if (kind === "organisation") return titleInitials(text) || fallback;
  // Cleaning can leave a name part with punctuation only, which is no initial.
  const parts = text.split(/\s+/).map((part) => part.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean);
  return parts.length > 0 ? initialsFromName(parts.join(" ")) : fallback;
}

/** The parts that are present, cleaned, without repeats. */
export function joinPosterParts(parts: ReadonlyArray<string | null | undefined>, separator = ", "): string | null {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const part of parts) {
    const text = posterSafeText(part);
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    kept.push(text);
  }
  return kept.length > 0 ? kept.join(separator) : null;
}

export type PosterAccent = { from: string; to: string };

/** Restrained gradients around the brand blue and ink; each carries white text at AA contrast. */
export const POSTER_ACCENTS: readonly PosterAccent[] = [
  { from: "#2437d4", to: "#1526b0" },
  { from: "#3b52f0", to: "#161f36" },
  { from: "#1f35d8", to: "#0f6a4c" },
  { from: "#0f6a4c", to: "#0b1224" },
  { from: "#4658e8", to: "#1829b4" },
];

/** The same record always gets the same monogram colour. */
export function pickPosterAccent(seed: string | null | undefined): PosterAccent {
  const value = seed ?? "";
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return POSTER_ACCENTS[hash % POSTER_ACCENTS.length]!;
}

/* -------------------------------------------------------------------- date */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** "14 Dec 2026" in India time, or null when the listing has no valid date. */
export function posterDate(createdAt: string | null | undefined): string | null {
  if (!createdAt) return null;
  const time = Date.parse(createdAt);
  if (!Number.isFinite(time)) return null;
  const india = new Date(time + IST_OFFSET_MS);
  return `${india.getUTCDate()} ${MONTHS[india.getUTCMonth()]} ${india.getUTCFullYear()}`;
}

/** "Posted 14 Dec 2026", or null when the listing has no valid date. */
export function postedDateLabel(createdAt: string | null | undefined): string | null {
  const date = posterDate(createdAt);
  return date ? `Posted ${date}` : null;
}

/* -------------------------------------------------------------------- demo */

/** Every labelled seed id carries this infix (see DEMO_RECORD_ID_LIKE in src/lib/domain/demo.ts). */
const SEED_ID_INFIX = "-0000-4000-8000-";

/**
 * Whether a record id belongs to the labelled demonstration network. Broader
 * than the strict id shape on purpose: the second seed batch (ids such as
 * f2100000-0000-4000-8000-...) must be labelled too, and a wrongly labelled
 * live record is far less harmful on a shared poster than an unlabelled demo.
 */
export function isSeedRecordId(id: string | null | undefined): boolean {
  return typeof id === "string" && id.length === 36 && id.toLowerCase().includes(SEED_ID_INFIX);
}

/* ------------------------------------------------------------------- chips */

/**
 * The words the profile page, the badge, the embed and the link-preview card
 * use for the same flags (see src/lib/embed/subject.ts), so a poster never
 * names a verification differently from the page it points at.
 */
export const PERSON_CHIP_LABELS = {
  identity: "Identity verified",
  employment: "Employment verified",
} as const;

/** "1 verified project", "3 verified projects"; null for anything that is not a positive whole number. */
export function verifiedProjectsLabel(count: unknown): string | null {
  if (typeof count !== "number" || !Number.isInteger(count) || count <= 0) return null;
  return `${count} verified project${count === 1 ? "" : "s"}`;
}

/**
 * The verification chips of the passport poster. A chip appears only for a
 * flag that is strictly `true` on the record, and the project chip only for a
 * positive count of verified projects. Nothing else can produce a chip, and a
 * record with none gets an empty list (the poster then makes no claim at all).
 */
export function selectPersonChips(input: {
  identityVerified?: unknown;
  employmentVerified?: unknown;
  verifiedProjects?: unknown;
}): string[] {
  const chips: string[] = [];
  if (input.identityVerified === true) chips.push(PERSON_CHIP_LABELS.identity);
  if (input.employmentVerified === true) chips.push(PERSON_CHIP_LABELS.employment);
  const projects = verifiedProjectsLabel(input.verifiedProjects);
  if (projects) chips.push(projects);
  return chips;
}

/* ------------------------------------------------------------------- roles */

export type PosterRole = { kind: "job" | "gig"; id: string; title: string; place: string | null; createdAt: string };

export const MAX_POSTER_ROLES = 5;

/**
 * The roles a company poster lists: newest first, without repeats, at most
 * `max`. `more` is how many further open roles exist. A role whose title
 * cannot be drawn (see posterSafeText) is not listed but is still counted in
 * `more`, so the poster never understates what is open; only a role with no
 * title at all is ignored.
 */
export function selectPosterRoles(
  roles: readonly PosterRole[],
  max: number = MAX_POSTER_ROLES,
): { roles: PosterRole[]; more: number } {
  const seen = new Set<string>();
  const usable: PosterRole[] = [];
  let open = 0;
  for (const role of roles) {
    const key = `${role.kind}:${role.id}`;
    if (typeof role.title !== "string" || !role.title.trim() || seen.has(key)) continue;
    seen.add(key);
    open += 1;
    const title = posterSafeText(role.title);
    if (!title) continue;
    usable.push({ ...role, title, place: posterSafeText(role.place) || null });
  }
  usable.sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
  const limit = Math.max(0, Math.floor(max));
  const listed = usable.slice(0, limit);
  return { roles: listed, more: Math.max(0, open - listed.length) };
}

/** A listing may be advertised only while it is open: not closed, and (for gigs) not out of seats. */
export function listingIsOpen(listing: { closedAt?: string | null; seats?: number | null }): boolean {
  if (listing.closedAt) return false;
  return listing.seats !== 0;
}

/* -------------------------------------------------------------------- urls */

export type PosterKind = "job" | "gig" | "company" | "person";

/** Site-relative canonical page of a job or gig. */
export function listingPath(kind: "job" | "gig", id: string): string {
  return `/${kind === "job" ? "jobs" : "gigs"}/${encodeURIComponent(id)}`;
}

/** Join a site-relative path onto an origin. */
export function posterAbsoluteUrl(origin: string, path: string): string {
  const normalised = path.startsWith("/") ? path : `/${path}`;
  return `${origin.replace(/\/+$/, "")}${normalised}`;
}

/** The URL as printed on the poster: no scheme, no "www.", no trailing slash. */
export function posterDisplayUrl(url: string): { host: string; path: string; full: string } {
  try {
    const parsed = new URL(url);
    const host = parsed.host.replace(/^www\./, "");
    const path = parsed.pathname.replace(/\/+$/, "");
    return { host, path, full: `${host}${path}` };
  } catch {
    const full = url.replace(/^[a-z]+:\/\//i, "").replace(/\/+$/, "");
    const slash = full.indexOf("/");
    return slash < 0 ? { host: full, path: "", full } : { host: full.slice(0, slash), path: full.slice(slash), full };
  }
}

export type PosterAddress = {
  /** The lines printed under the hint: the whole address, or the site host alone. */
  lines: string[];
  /** Whether the lines are the complete address of the page (something a reader could type). */
  whole: boolean;
};

/**
 * The address printed beside the QR code. A cut address cannot be typed, so it
 * is never printed with an ellipsis: the whole address on one line when it
 * fits, host and path on a line each when both fit, and otherwise the site
 * host alone (`whole` is then false and the poster says the code opens the
 * page, instead of inviting the reader to type an address that is not there).
 */
export function posterAddressLines(url: string, fontSize: number, maxWidth: number): PosterAddress {
  const shown = posterDisplayUrl(url);
  const fits = (text: string) => posterSafeText(text) === text && posterTextWidth(text, fontSize) <= maxWidth;
  if (fits(shown.full)) return { lines: [shown.full], whole: true };
  if (shown.path && fits(shown.host) && fits(shown.path)) return { lines: [shown.host, shown.path], whole: true };
  const host = truncateToWidth(shown.host, fontSize, maxWidth);
  return { lines: host ? [host] : [], whole: !shown.path && fits(shown.host) };
}

/** What a poster address may carry as its record key (a listing id, an organisation slug or a handle). */
const POSTER_KEY = /^[A-Za-z0-9][A-Za-z0-9._-]{0,159}$/;

/**
 * The record key from the last path segment of a poster address: one trailing
 * ".png" is dropped. Null for anything that is not a plain key, so a strange
 * segment is a 404 and never part of a redirect.
 */
export function posterKeyFromSegment(segment: string | null | undefined): string | null {
  if (typeof segment !== "string") return null;
  const key = segment.replace(/\.png$/i, "");
  return POSTER_KEY.test(key) ? key : null;
}

/**
 * Site-relative address of a poster image, for share-sheet links. This is the
 * one canonical address of each variant: the path ends in ".png" (so the
 * session proxy, whose matcher skips image paths, never runs for it and no
 * session cookie can ride on the cached response), "format" appears only for
 * the square poster and "download" only when asked for. Every other spelling
 * is redirected here, which keeps the cache to four addresses per record.
 */
export function posterPath(
  kind: PosterKind,
  key: string,
  options: { format?: PosterFormat; download?: boolean } = {},
): string {
  const params = new URLSearchParams();
  if (options.format === "square") params.set("format", "square");
  if (options.download) params.set("download", "1");
  const query = params.toString();
  return `/poster/${kind}/${encodeURIComponent(key)}.png${query ? `?${query}` : ""}`;
}

/**
 * The one canonical address of the requested poster variant, and whether the
 * request already uses it. Unknown parameters, unknown formats, other
 * spellings of the flags and a path without ".png" all map to the same
 * address, so each record has exactly four cacheable poster addresses.
 */
export function canonicalPosterRequest(
  requestUrl: string,
  kind: PosterKind,
  segment: string,
): { key: string; canonical: string; isCanonical: boolean } | null {
  const key = posterKeyFromSegment(segment);
  if (!key) return null;
  const url = new URL(requestUrl);
  const canonical = posterPath(kind, key, {
    format: parsePosterFormat(url.searchParams.get("format")),
    download: wantsDownload(url.searchParams.get("download")),
  });
  return { key, canonical, isCanonical: `${url.pathname}${url.search}` === canonical };
}

/* --------------------------------------------------------------- filenames */

/** Lower-case ASCII words joined with hyphens; empty when nothing usable remains. */
export function filenameSlug(value: string | null | undefined, max = 48): string {
  const slug = (value ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.slice(0, Math.max(0, max)).replace(/-+$/, "");
}

const FILENAME_PREFIX: Record<PosterKind, string> = {
  job: "identiti-hiring",
  gig: "identiti-hiring",
  company: "identiti-now-hiring",
  person: "identiti-passport",
};

/** "identiti-hiring-site-engineer-acme-interiors-story.png": safe in a header and on every file system. */
export function posterFilename(kind: PosterKind, parts: ReadonlyArray<string | null | undefined>, format: PosterFormat): string {
  const name = filenameSlug(parts.map((part) => filenameSlug(part)).filter(Boolean).join("-"), 64);
  return [FILENAME_PREFIX[kind], name, format].filter(Boolean).join("-") + ".png";
}

/** Content-Disposition value. The filename is already plain ASCII, so no encoding variant is needed. */
export function contentDisposition(filename: string, download: boolean): string {
  const safe = filename.replace(/[^A-Za-z0-9._-]/g, "") || "identiti-poster.png";
  return `${download ? "attachment" : "inline"}; filename="${safe}"`;
}

export const POSTER_CACHE_CONTROL = "public, s-maxage=600";

/* ------------------------------------------------------------------- media */

const SEED_PHOTO_HOST = "images.unsplash.com";
/** The one public bucket the app's media helper (src/lib/media/public-url.ts) builds addresses in. */
export const POSTER_PUBLIC_BUCKET_PREFIX = "/storage/v1/object/public/identity-public/";

/**
 * Whether the server may fetch this image. Media paths come from user-editable
 * records and a stored value may be a full URL, so only what the public media
 * helper produces for this deployment is ever requested: an object in the
 * public bucket of the configured Supabase project. The seed photo host is
 * allowed for demonstration records only, so a live record can never have a
 * stock photograph drawn as its own. Other Supabase projects, other hosts and
 * URLs with credentials are refused, and the poster draws a monogram.
 */
export function isAllowedPosterMediaUrl(
  url: string | null | undefined,
  supabaseBase: string | null | undefined,
  options: { demo?: boolean } = {},
): boolean {
  if (!url) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.username || parsed.password) return false;
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
  if (supabaseBase) {
    try {
      const base = new URL(supabaseBase);
      if (parsed.origin === base.origin) {
        return parsed.pathname.startsWith(POSTER_PUBLIC_BUCKET_PREFIX) && parsed.pathname.length > POSTER_PUBLIC_BUCKET_PREFIX.length;
      }
    } catch {
      // An invalid configured base allows nothing.
    }
  }
  if (options.demo !== true) return false;
  return parsed.protocol === "https:" && !parsed.port && parsed.hostname === SEED_PHOTO_HOST && parsed.pathname.startsWith("/photo-");
}

export type PosterImageType = "image/png" | "image/jpeg" | "image/gif";

/**
 * The image type from the first bytes, or null for anything the renderer must
 * not be given. WebP is refused on purpose: the poster renderer draws it as a
 * blank tile without raising an error, so a monogram is the honest fallback.
 * SVG, HTML and every other payload are refused as well.
 */
export function sniffPosterImageType(bytes: Uint8Array): PosterImageType | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "image/gif";
  return null;
}

/**
 * Pixel size from the image's own header, or null when it cannot be read.
 * Checked before the renderer decodes the file: a few kilobytes of compressed
 * PNG can declare a canvas that decodes to gigabytes.
 */
export function posterImageSize(bytes: Uint8Array, type: PosterImageType): { width: number; height: number } | null {
  const u16 = (offset: number) => (bytes[offset]! << 8) | bytes[offset + 1]!;
  const u32 = (offset: number) => bytes[offset]! * 0x1000000 + ((bytes[offset + 1]! << 16) | (bytes[offset + 2]! << 8) | bytes[offset + 3]!);
  if (type === "image/png") {
    // Signature (8), chunk length (4), "IHDR" (4), width (4), height (4).
    if (bytes.length < 24 || bytes[12] !== 0x49 || bytes[13] !== 0x48 || bytes[14] !== 0x44 || bytes[15] !== 0x52) return null;
    return { width: u32(16), height: u32(20) };
  }
  if (type === "image/gif") {
    if (bytes.length < 10) return null;
    return { width: bytes[6]! | (bytes[7]! << 8), height: bytes[8]! | (bytes[9]! << 8) };
  }
  // JPEG: walk the segments to the first start-of-frame marker.
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1]!;
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) return null;
    const length = u16(offset + 2);
    if (length < 2) return null;
    const startOfFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (startOfFrame) return { width: u16(offset + 7), height: u16(offset + 5) };
    offset += 2 + length;
  }
  return null;
}

/** Longest side, in pixels, of an image a poster will decode. */
export const POSTER_MEDIA_MAX_SIDE = 4096;

/** Whether the bytes are a drawable image of a sane pixel size. Unreadable headers are refused. */
export function posterImageIsDrawable(bytes: Uint8Array): PosterImageType | null {
  const type = sniffPosterImageType(bytes);
  if (!type) return null;
  const size = posterImageSize(bytes, type);
  if (!size || size.width < 1 || size.height < 1) return null;
  if (size.width > POSTER_MEDIA_MAX_SIDE || size.height > POSTER_MEDIA_MAX_SIDE) return null;
  return type;
}

/** Sent with every image fetch so image services that negotiate formats answer with one the renderer can draw. */
export const POSTER_MEDIA_ACCEPT = "image/png,image/jpeg";

/** Largest source image a poster will embed. Bigger files fall back to the monogram. */
export const POSTER_MEDIA_MAX_BYTES = 4 * 1024 * 1024;
/** How long one image fetch may take before the poster falls back to the monogram. */
export const POSTER_MEDIA_TIMEOUT_MS = 3500;
