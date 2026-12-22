/**
 * Count lines for public numbers ("128 live passports").
 *
 * A number on a public page must come from a real count of live rows (see
 * countLive in src/lib/data/count-live.ts) and must be worth saying. Below the
 * caller's threshold, and whenever the count is unknown because the read
 * failed, there is no line at all: never a fake "0" and never a guess.
 */

/** A noun as one word or phrase ("open job"), or both forms for irregular nouns. */
export type CountNoun = string | Readonly<{ one: string; other: string }>;

const GROUPED = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

function alreadyPlural(word: string) {
  // "jobs", "brands"; not "glass", "status" or "analysis".
  return /[^s]s$/i.test(word) && !/(?:us|is)$/i.test(word);
}

function pluralOf(word: string) {
  if (alreadyPlural(word)) return word;
  if (/[^aeiou]y$/i.test(word)) return `${word.slice(0, -1)}ies`;
  if (/(?:s|x|z|ch|sh)$/i.test(word)) return `${word}es`;
  return `${word}s`;
}

function singularOf(word: string) {
  if (/[^aeiou]ies$/i.test(word)) return `${word.slice(0, -3)}y`;
  if (/(?:ss|x|z|ch|sh)es$/i.test(word)) return word.slice(0, -2);
  if (alreadyPlural(word)) return word.slice(0, -1);
  return word;
}

/**
 * The noun for a count: one form for exactly 1, the other for every other count.
 * A plain string may be singular ("job") or plural ("jobs"); the last word is
 * inflected ("open job" → "open jobs"). Pass `{ one, other }` for irregular nouns.
 */
export function pluralNoun(count: number, noun: CountNoun): string {
  if (typeof noun !== "string") return count === 1 ? noun.one : noun.other;
  const text = noun.trim();
  if (!text) return "";
  return count === 1 ? singularOf(text) : pluralOf(text);
}

/** Indian digit grouping ("1,23,456"), the same on the server and in the browser. */
export function formatCount(count: number): string {
  return GROUPED.format(Math.trunc(count));
}

/**
 * "128 live passports", or null when the count is unknown (a failed read),
 * not a whole non-negative number, or below `min` (default 1, so "0 jobs" is
 * never printed). Pass a higher `min` where a small number would read as an
 * empty network, for example a home page statistic.
 */
export function formatCountLine(
  count: number | null | undefined,
  noun: CountNoun,
  options: Readonly<{ min?: number }> = {},
): string | null {
  if (typeof count !== "number" || !Number.isFinite(count)) return null;
  const whole = Math.trunc(count);
  const min = Math.max(1, Math.trunc(options.min ?? 1));
  if (whole < min) return null;
  const word = pluralNoun(whole, noun);
  if (!word) return null;
  return `${formatCount(whole)} ${word}`;
}
