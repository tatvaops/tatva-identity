/**
 * Pure text, chip and colour helpers for the link-preview (Open Graph) cards.
 *
 * The cards are drawn with the single font bundled with next/og. Anything that
 * font cannot draw would make the renderer download a fallback font at request
 * time, so text is first reduced to the characters the bundled font covers.
 */

/**
 * Basic Latin, Latin-1 and Latin Extended-A, plus the punctuation the cards
 * use. og-font.test.ts renders every character this lets through with the
 * network blocked, so the list is proven against the bundled font.
 */
const UNSUPPORTED = /[^\u0020-\u007e\u00a1-\u017f\u2013\u2014\u2018\u2019\u201c\u201d\u2026]/g;
/**
 * Inside that range but not in the bundled font (soft hyphen and eleven rare
 * Latin Extended-A letters): each would trigger a fallback-font download.
 */
const NO_GLYPH = /[\u00ad\u0114\u0115\u012c\u012d\u0138\u013f\u0140\u0149\u014e\u014f\u017f]/g;
/** Invisible format characters (zero-width, joiners, direction marks, BOM): removed without leaving a gap. */
const INVISIBLE = /[\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufe00-\ufe0f\ufeff]/g;

const SEPARATORS = "\\-\\u2013\\u2014,;:/|";
const EMPTY_PAIRS = new RegExp(`\\([\\s${SEPARATORS}.]*\\)|\\[[\\s${SEPARATORS}.]*\\]|\\{[\\s${SEPARATORS}.]*\\}`, "g");
const REPEATED_SEPARATOR = new RegExp(`([${SEPARATORS}])(?:\\s*[${SEPARATORS}])+`, "g");
const LEADING_SEPARATORS = new RegExp(`^[\\s${SEPARATORS}.]+`);
const TRAILING_SEPARATORS = new RegExp(`[\\s${SEPARATORS}]+$`);

const WORD_CHARACTER = /[\p{L}\p{N}]/gu;

function wordCharacters(value: string): number {
  return value.match(WORD_CHARACTER)?.length ?? 0;
}

/**
 * At least this share of a line's letters and digits must be drawable. Below
 * it the remainder is a fragment ("K" out of a Devanagari name), so the line
 * is treated as empty and the caller falls back or omits it.
 */
export const OG_MIN_DRAWABLE_SHARE = 0.5;

/** What stripping leaves behind: "Rajesh () Kumar", "- Carpenter", "Pune, , India". */
function tidyAfterStrip(value: string): string {
  return value
    .replace(EMPTY_PAIRS, " ")
    .replace(REPEATED_SEPARATOR, "$1")
    .replace(/\s+([,;:])/g, "$1")
    .replace(/\s+/g, " ")
    .replace(LEADING_SEPARATORS, "")
    .replace(TRAILING_SEPARATORS, "");
}

function drawable(value: string | null | undefined, rupee: string): string {
  if (!value) return "";
  const source = value.normalize("NFC").replace(INVISIBLE, "").replace(/[\u00a0\s]+/g, " ").trim();
  const prepared = source.replace(/\u20b9\s?/g, rupee).replace(/[\u2022\u00b7]/g, "-");
  const kept = prepared.replace(UNSUPPORTED, "").replace(NO_GLYPH, "").replace(/\s+/g, " ").trim();
  // Nothing was removed: the text is the author's own, punctuation included.
  if (kept === prepared) return kept;
  const tidy = tidyAfterStrip(kept);
  const before = wordCharacters(source);
  if (before > 0 && wordCharacters(source.replace(UNSUPPORTED, "").replace(NO_GLYPH, "")) / before < OG_MIN_DRAWABLE_SHARE) return "";
  return tidy;
}

/**
 * One line of drawable text: control characters, emoji and other scripts
 * removed, and the punctuation they leave behind tidied. Empty when most of
 * the line could not be drawn.
 */
export function ogSafeText(value: string | null | undefined): string {
  return drawable(value, "Rs ");
}

/** The same for names and titles of people and organisations: a rupee sign is dropped, not spelled out. */
export function ogNameText(value: string | null | undefined): string {
  return drawable(value, "");
}

/** Cut at a word boundary where one is near, and mark the cut with an ellipsis. */
export function truncateText(value: string | null | undefined, max: number): string {
  const text = ogSafeText(value);
  if (max <= 0) return "";
  if (text.length <= max) return text;
  if (max === 1) return "\u2026";
  const hard = text.slice(0, max - 1);
  const lastSpace = hard.lastIndexOf(" ");
  const cut = lastSpace >= Math.floor(max * 0.6) ? hard.slice(0, lastSpace) : hard;
  return `${cut.replace(/[\s,;:.\-\u2013\u2014]+$/, "")}\u2026`;
}

/** Up to two initials for the monogram shown when a record has no image. */
export function monogram(name: string | null | undefined, fallback = "I"): string {
  const words = ogNameText(name)
    .split(" ")
    .map((word) => word.replace(/[^A-Za-z0-9\u00c0-\u017f]/g, ""))
    .filter(Boolean);
  if (words.length === 0) return fallback;
  const first = words[0][0];
  const second = words.length > 1 ? words[words.length - 1][0] : "";
  return `${first}${second}`.toUpperCase();
}

/**
 * Initials for an organisation: its first two words, like its tile on the site and its posters
 * ("Demonstration contractor 35" is "DC"). People use `monogram`, the first and last name.
 */
export function organisationMonogram(name: string | null | undefined, fallback = "I"): string {
  const words = ogNameText(name)
    .split(/[^A-Za-z0-9\u00c0-\u017f]+/)
    .filter(Boolean);
  if (words.length === 0) return fallback;
  return (words.length === 1 ? words[0].slice(0, 2) : `${words[0][0]}${words[1][0]}`).toUpperCase();
}

export type OgAccent = { from: string; to: string };

/** Restrained gradients around the brand blue and ink; every pair carries white text. */
export const OG_ACCENTS: readonly OgAccent[] = [
  { from: "#2437d4", to: "#1526b0" },
  { from: "#1f35d8", to: "#0f7a56" },
  { from: "#3b52f0", to: "#161f36" },
  { from: "#0f7a56", to: "#0b1224" },
  { from: "#c24400", to: "#7a2b00" },
  { from: "#4f63ff", to: "#1829b4" },
];

/** The same record always gets the same monogram colour. */
export function pickAccent(seed: string | null | undefined): OgAccent {
  const value = seed ?? "";
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return OG_ACCENTS[hash % OG_ACCENTS.length];
}

export type ChipCandidate = { label: string; active: unknown };

/**
 * Evidence chips for flags that are strictly `true` in the data. A missing,
 * null or truthy-but-not-boolean value never produces a chip.
 */
export function selectChips(candidates: readonly ChipCandidate[], max = 3): string[] {
  const labels: string[] = [];
  for (const candidate of candidates) {
    if (candidate.active !== true) continue;
    const label = ogSafeText(candidate.label);
    if (!label || labels.includes(label)) continue;
    labels.push(label);
    if (labels.length >= max) break;
  }
  return labels;
}

/** "Locality, City" style line from the parts that are present, without repeats. */
export function joinParts(parts: ReadonlyArray<string | null | undefined>, separator = ", "): string | null {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const part of parts) {
    const text = ogSafeText(part);
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    kept.push(text);
  }
  return kept.length > 0 ? kept.join(separator) : null;
}

/** "general_contractor" to "General contractor". */
export function humanise(value: string | null | undefined): string | null {
  const text = ogSafeText(value?.replaceAll("_", " "));
  if (!text) return null;
  return text[0].toUpperCase() + text.slice(1);
}

/** Title size and length budget so long names still fit. `wide` is the layout without a cover photo. */
export function titleScale(title: string, wide: boolean): { fontSize: number; maxChars: number } {
  const length = ogSafeText(title).length;
  const steps = wide
    ? [
        { upTo: 22, fontSize: 76, maxChars: 44 },
        { upTo: 44, fontSize: 62, maxChars: 54 },
        { upTo: Infinity, fontSize: 52, maxChars: 64 },
      ]
    : [
        { upTo: 16, fontSize: 68, maxChars: 30 },
        { upTo: 32, fontSize: 56, maxChars: 38 },
        // Three lines of about 24 characters fit the column beside the cover.
        { upTo: Infinity, fontSize: 46, maxChars: 70 },
      ];
  const step = steps.find((item) => length <= item.upTo) ?? steps[steps.length - 1];
  return { fontSize: step.fontSize, maxChars: step.maxChars };
}
