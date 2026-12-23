import { listingIsOpen, posterCanDraw } from "../poster/poster-text";
import { GIG_DURATION_OPTIONS } from "./posting-ui-readiness";

/**
 * Display rules for the facts printed on job and gig rows, detail pages and
 * search results. Pure: no data access, no formatting that depends on the clock.
 *
 * Three jobs:
 * 1. Seed records carry filler such as "Demonstration pay label" or
 *    "Next demonstration window". Those say nothing, so they are dropped instead
 *    of being printed as if they were facts. The record keeps its Demo label;
 *    only the empty value is hidden.
 * 2. Stored enum values ("project", "1_shift") are turned into words.
 * 3. A typed time keeps its am or pm on the same line ("8 pm", never "8" / "pm").
 */

const PLACEHOLDER = /\bdemonstration\b|\bfictional\b|\bplaceholder\b|\bdemo[- ]?net\b|\bdemo (?:window|band|pay|site)\b/i;

/** The trimmed value, or null when it is blank or seed filler. Real values pass through unchanged. */
export function openingFactValue(value: string | null | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  return PLACEHOLDER.test(text) ? null : text;
}

/**
 * Ties each time to its am or pm with a no-break space ("8 pm", "4 a.m."), so a
 * fact that wraps reads "Night, 8 pm / to 4 am" and never leaves "am" alone on a
 * line. A word that only starts with am or pm ("8 amps") is left alone.
 */
export function keepTimesWhole(value: string): string {
  return value.replace(/(\d)\s+([ap]\.?m\.?)(?![a-z])/gi, "$1\u00a0$2");
}

const DURATION_LABELS: ReadonlyMap<string, string> = new Map(GIG_DURATION_OPTIONS.map((option) => [option.value, option.label]));

/**
 * A gig duration in words. The stored "project" value means the gig runs for as
 * long as the site project does, so it reads "Project length" rather than a bare
 * lowercase "project". Unknown values lose their underscores and gain a capital.
 */
export function gigDurationText(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  if (raw === "project") return "Project length";
  const known = DURATION_LABELS.get(raw);
  if (known) return known;
  const words = openingFactValue(raw.replaceAll("_", " ").replace(/\s+/g, " "));
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : null;
}

/** "3 seats left", "1 seat left" or "All seats filled". Null when the gig names no seat count. */
export function seatsLeftText(seats: number | null | undefined): string | null {
  if (seats == null || !Number.isFinite(seats)) return null;
  if (seats <= 0) return "All seats filled";
  return `${seats} ${seats === 1 ? "seat" : "seats"} left`;
}

type JobFactSource = { city: string | null; experienceLabel: string | null; salaryLabel: string | null };

export type JobFacts = { city: string | null; experience: string | null; pay: string | null };

/** The printable facts of a job. Each is null when the record has nothing real to say. */
export function jobFacts(job: JobFactSource): JobFacts {
  return {
    city: openingFactValue(job.city),
    experience: openingFactValue(job.experienceLabel),
    pay: openingFactValue(job.salaryLabel),
  };
}

type GigFactSource = {
  siteName: string | null;
  trade: string | null;
  shiftLabel: string | null;
  payLabel: string | null;
  startLabel: string | null;
  duration: string | null;
  distanceKm: number | null;
  seats: number | null;
};

export type GigFacts = {
  site: string | null;
  trade: string | null;
  shift: string | null;
  pay: string | null;
  start: string | null;
  duration: string | null;
  distance: string | null;
  seats: string | null;
  /** True when the gig names a seat count and none are left. */
  full: boolean;
};

/** The printable facts of a gig. Each is null when the record has nothing real to say. */
export function gigFacts(gig: GigFactSource): GigFacts {
  // The employer types this number; it is not measured from the reader, so it never says "away".
  const distance = gig.distanceKm != null && Number.isFinite(gig.distanceKm) && gig.distanceKm >= 0 ? `${gig.distanceKm} km` : null;
  // Employers type times into these two ("Night, 8 pm to 4 am", "Tomorrow, 7 am"): every row, card and grid that wraps them keeps each time whole.
  const shift = openingFactValue(gig.shiftLabel);
  const start = openingFactValue(gig.startLabel);
  return {
    site: openingFactValue(gig.siteName),
    trade: openingFactValue(gig.trade),
    shift: shift ? keepTimesWhole(shift) : null,
    pay: openingFactValue(gig.payLabel),
    start: start ? keepTimesWhole(start) : null,
    duration: gigDurationText(gig.duration),
    distance,
    seats: seatsLeftText(gig.seats),
    full: gig.seats != null && gig.seats <= 0,
  };
}

/**
 * At most `limit` facts for a one-line chip row, in the order given, skipping
 * blanks and repeats (a trade that is also the shift label prints once).
 */
export function leadingFacts(values: ReadonlyArray<string | null | undefined>, limit = 3): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const text = value?.trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * The place to print beside an organisation name, or null when the name
 * already ends with it ("Studio One — Bengaluru" beside "Bengaluru" would read
 * the city twice). Only a whole trailing word counts: "Bengaluru Build Co"
 * keeps "Bengaluru", and "Studio Rampune" keeps "Pune".
 */
export function placeBesideName(name: string | null | undefined, place: string | null | undefined): string | null {
  const shown = place?.trim();
  if (!shown) return null;
  const owner = name?.trim().toLowerCase();
  if (!owner) return shown;
  const needle = shown.toLowerCase();
  if (!owner.endsWith(needle)) return shown;
  const before = owner.slice(0, owner.length - needle.length);
  // The name is the place itself, or the place follows a space or punctuation (a vowel sign is neither).
  return before === "" || /[^\p{L}\p{M}\p{N}]$/u.test(before) ? null : shown;
}

/* ------------------------------------------------------------------ paging */

/**
 * Where to send a visitor who opened a page with no rows on it: the last page
 * that has rows, or page 1 when nothing matches or the total is unknown. Null
 * when the page should render as it is (it has rows, or it is page 1).
 */
export function pageToShowInstead(input: { page: number; pageSize: number; received: number; total?: number | null }): number | null {
  if (input.received > 0 || input.page <= 1) return null;
  if (typeof input.total !== "number" || !Number.isFinite(input.total) || input.total <= 0) return 1;
  const last = Math.max(1, Math.ceil(input.total / Math.max(1, Math.floor(input.pageSize))));
  return last < input.page ? last : 1;
}

/* ----------------------------------------------------------------- posters */

/**
 * Whether the share sheet may offer the poster downloads for a listing. Mirrors
 * the poster route (jobPoster / gigPoster in src/lib/poster/poster-model.ts): the
 * listing is open (not closed, and a gig still has seats), and both its title and
 * the employer's name can be drawn. Anything else would download a 404.
 */
export function openingPosterable(
  listing: { closedAt?: string | null; seats?: number | null; title: string | null | undefined },
  employerName: string | null | undefined,
): boolean {
  return listingIsOpen(listing) && posterCanDraw(listing.title) && posterCanDraw(employerName);
}
