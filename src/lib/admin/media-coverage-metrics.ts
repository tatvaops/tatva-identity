/**
 * Pure helpers for the operator "Media coverage" report (/admin/media-coverage).
 * No I/O here: percentages, real vs demonstration splits, the missing-image
 * lists, the broken-image sample and the storage-host allowlist are all plain
 * functions so they can be unit tested.
 */

export const MISSING_LIST_LIMIT = 50;
export const MEDIA_SAMPLE_MAX = 60;
export const MEDIA_CHECK_CONCURRENCY = 8;
export const MEDIA_CHECK_TIMEOUT_MS = 3000;

/** Public object path of the project's own storage. Nothing else is ever requested. */
const STORAGE_PUBLIC_PREFIX = "/storage/v1/object/public/";

/** A stored media value counts only when it has visible characters. */
export function hasMedia(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

/** Whole-number percentage, or null when there is nothing to measure (never a made-up 0%). */
export function coveragePercent(part: number, total: number): number | null {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return null;
  const bounded = Math.min(Math.max(part, 0), total);
  return Math.round((bounded / total) * 100);
}

export function formatCoverage(part: number, total: number): string {
  const percent = coveragePercent(part, total);
  if (percent === null) return "No records";
  return `${part} of ${total} (${percent}%)`;
}

export type CoverageRecord = {
  id: string;
  /** Photo, logo or the single image the public page leads with. */
  primary: string | null | undefined;
  /** Cover or gallery slot. Leave undefined when the entity has no second slot. */
  secondary?: string | null;
  demo: boolean;
  createdAt: string | null;
};

export type CoverageCounts = {
  total: number;
  withPrimary: number;
  withSecondary: number;
  /** Records with no image in any slot. */
  withNone: number;
};

export type CoverageSummary = CoverageCounts & {
  real: CoverageCounts;
  demo: CoverageCounts;
};

function emptyCounts(): CoverageCounts {
  return { total: 0, withPrimary: 0, withSecondary: 0, withNone: 0 };
}

export function summariseCoverage(
  records: readonly CoverageRecord[],
  options: { hasSecondarySlot: boolean },
): CoverageSummary {
  const all = emptyCounts();
  const real = emptyCounts();
  const demo = emptyCounts();
  for (const record of records) {
    const primary = hasMedia(record.primary);
    const secondary = options.hasSecondarySlot && hasMedia(record.secondary);
    for (const bucket of [all, record.demo ? demo : real]) {
      bucket.total += 1;
      if (primary) bucket.withPrimary += 1;
      if (secondary) bucket.withSecondary += 1;
      if (!primary && !secondary) bucket.withNone += 1;
    }
  }
  return { ...all, real, demo };
}

export type MissingSlots = { primary: boolean; secondary: boolean };

export function missingSlots(record: CoverageRecord, options: { hasSecondarySlot: boolean }): MissingSlots {
  return {
    primary: !hasMedia(record.primary),
    secondary: options.hasSecondarySlot && !hasMedia(record.secondary),
  };
}

function timeOf(iso: string | null | undefined): number {
  if (!iso) return 0;
  const value = Date.parse(iso);
  return Number.isFinite(value) ? value : 0;
}

function isMissing(slots: MissingSlots): boolean {
  return slots.primary || slots.secondary;
}

/**
 * Every record that misses at least one image slot, most urgent first: records
 * without their main image (photo, logo, cover) come before records that only
 * lack the second slot, and each group is newest first. Without this order the
 * many records lacking only a cover would crowd out the few with no photo.
 */
export function rankMissing<T extends CoverageRecord>(records: readonly T[], options: { hasSecondarySlot: boolean }): T[] {
  return records
    .map((record) => ({ record, slots: missingSlots(record, options) }))
    .filter((entry) => isMissing(entry.slots))
    .sort((a, b) => {
      if (a.slots.primary !== b.slots.primary) return a.slots.primary ? -1 : 1;
      return timeOf(b.record.createdAt) - timeOf(a.record.createdAt);
    })
    .map((entry) => entry.record);
}

/** First page of `rankMissing`, capped at 50. */
export function recentMissing<T extends CoverageRecord>(
  records: readonly T[],
  options: { hasSecondarySlot: boolean; limit?: number },
): T[] {
  const limit = Math.max(0, Math.min(options.limit ?? MISSING_LIST_LIMIT, MISSING_LIST_LIMIT));
  return rankMissing(records, options).slice(0, limit);
}

/** Page number from a URL value: a whole number from 1, anything else is page 1. */
export function parsePageParam(value: string | null | undefined): number {
  if (!value || !/^\d{1,6}$/.test(value)) return 1;
  return Math.max(1, Number.parseInt(value, 10));
}

export type MissingPage<T> = {
  rows: T[];
  /** Records missing any slot. */
  total: number;
  /** Records missing the main image (they are listed first). */
  missingPrimary: number;
  /** Page shown, clamped to the pages that exist. */
  page: number;
  pages: number;
  /** 1-based position of the first row shown, 0 when the list is empty. */
  from: number;
};

/** One 50-row page of the ranked missing list, so records beyond the first 50 stay reachable. */
export function missingPage<T extends CoverageRecord>(
  records: readonly T[],
  options: { hasSecondarySlot: boolean; page?: number },
): MissingPage<T> {
  const ranked = rankMissing(records, options);
  const pages = Math.max(1, Math.ceil(ranked.length / MISSING_LIST_LIMIT));
  const asked = Number.isFinite(options.page) ? Math.floor(options.page as number) : 1;
  const page = Math.min(Math.max(asked, 1), pages);
  const start = (page - 1) * MISSING_LIST_LIMIT;
  return {
    rows: ranked.slice(start, start + MISSING_LIST_LIMIT),
    total: ranked.length,
    missingPrimary: ranked.filter((record) => !hasMedia(record.primary)).length,
    page,
    pages,
    from: ranked.length === 0 ? 0 : start + 1,
  };
}

export type HeadlineCoverage = {
  counts: CoverageCounts;
  /** Which records the headline number is about. */
  basis: "real" | "demonstration" | "none";
  /** Demonstration records left out of the headline (0 when the headline is about them). */
  demoExcluded: number;
};

/**
 * The counts a headline tile should show. Real records lead whenever there are
 * any, so well-illustrated demonstration rows never inflate the first number an
 * operator reads; a type holding only demonstration rows is labelled as such.
 */
export function headlineCoverage(summary: CoverageSummary): HeadlineCoverage {
  if (summary.real.total > 0) return { counts: summary.real, basis: "real", demoExcluded: summary.demo.total };
  if (summary.demo.total > 0) return { counts: summary.demo, basis: "demonstration", demoExcluded: 0 };
  return { counts: summary.real, basis: "none", demoExcluded: 0 };
}

/**
 * SSRF guard for the broken-image check. A URL is requested only when it is
 * https, sits on exactly the project's own Supabase host (no sub-domain or
 * look-alike), carries no credentials or custom port, and points at the public
 * storage object path.
 */
export function isAllowedStorageUrl(url: string | null | undefined, supabaseBaseUrl: string | null | undefined): boolean {
  if (!url || !supabaseBaseUrl) return false;
  let target: URL;
  let base: URL;
  try {
    target = new URL(url);
    base = new URL(supabaseBaseUrl);
  } catch {
    return false;
  }
  if (target.protocol !== "https:" || base.protocol !== "https:") return false;
  if (target.username || target.password) return false;
  if (target.port !== base.port) return false;
  if (!base.hostname || target.hostname.toLowerCase() !== base.hostname.toLowerCase()) return false;
  // URL parsing has already collapsed "." and ".." segments, so this prefix is the real path.
  return target.pathname.startsWith(STORAGE_PUBLIC_PREFIX) && target.pathname.length > STORAGE_PUBLIC_PREFIX.length;
}

export type MediaCandidate = {
  /** Value as stored: a storage path or an absolute URL. */
  path: string | null | undefined;
  /** What the image is, e.g. "Photo" or "Cover". */
  slot: string;
  /** Record the image belongs to. */
  label: string;
  entity: string;
  adminHref: string;
  /** Most recent change we know of for the record. */
  recordedAt: string | null;
};

export type MediaSampleItem = MediaCandidate & { path: string; url: string };

export type MediaSample = {
  /** Own-storage URLs to request, newest first, at most `max`. */
  sample: MediaSampleItem[];
  /** Own-storage paths that exist beyond the sample. */
  notSampled: number;
  /** Stored values that point at another host. Never requested. */
  external: number;
  /** Stored values that could not be turned into a URL at all. */
  unresolved: number;
};

export function clampSampleSize(max: number | undefined): number {
  if (max === undefined || !Number.isFinite(max)) return MEDIA_SAMPLE_MAX;
  return Math.max(0, Math.min(Math.floor(max), MEDIA_SAMPLE_MAX));
}

/**
 * Picks the bounded sample for the broken-image check: newest first, one entry
 * per distinct URL, own storage host only.
 */
export function selectMediaSample(
  candidates: readonly MediaCandidate[],
  options: {
    resolve: (path: string) => string | null;
    supabaseBaseUrl: string | null | undefined;
    max?: number;
  },
): MediaSample {
  const max = clampSampleSize(options.max);
  const sorted = candidates
    .filter((candidate) => hasMedia(candidate.path))
    .slice()
    .sort((a, b) => timeOf(b.recordedAt) - timeOf(a.recordedAt));
  const seen = new Set<string>();
  const sample: MediaSampleItem[] = [];
  let notSampled = 0;
  let external = 0;
  let unresolved = 0;
  for (const candidate of sorted) {
    const path = (candidate.path as string).trim();
    const url = options.resolve(path);
    if (!url) {
      unresolved += 1;
      continue;
    }
    if (!isAllowedStorageUrl(url, options.supabaseBaseUrl)) {
      external += 1;
      continue;
    }
    if (seen.has(url)) continue;
    seen.add(url);
    if (sample.length < max) sample.push({ ...candidate, path, url });
    else notSampled += 1;
  }
  return { sample, notSampled, external, unresolved };
}

export type HeadOutcome = "ok" | "broken" | "inconclusive";

/**
 * Reads a HEAD answer. Only a 4xx says the object is not there (broken). A
 * missing answer (timeout, network error), a 5xx (storage trouble) or a 3xx
 * (redirects are not followed) says nothing about the image, so it is
 * inconclusive rather than broken.
 */
export function classifyHeadStatus(status: number | null): HeadOutcome {
  if (status === null || !Number.isFinite(status)) return "inconclusive";
  if (status >= 200 && status <= 299) return "ok";
  if (status >= 400 && status <= 499) return "broken";
  return "inconclusive";
}

/**
 * Whether a paged read stopped before the end of the table. With an exact count
 * that is a comparison; without one, a read that filled the row cap with a full
 * last page has to be treated as cut off.
 */
export function readWasTruncated(input: { rowsRead: number; exactCount: number | null; maxRows: number; lastPageFull: boolean }): boolean {
  if (input.exactCount !== null) return input.exactCount > input.rowsRead;
  return input.rowsRead >= input.maxRows && input.lastPageFull;
}

/** Runs `task` over `items` with at most `limit` in flight; results keep input order. */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const width = Math.max(1, Math.min(Math.floor(limit) || 1, items.length || 1));
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await task(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: width }, worker));
  return results;
}

/**
 * A search term for /admin/site-journals that is guaranteed to find a journal
 * by its title. That list cleans `q` with sanitizeJournalSearchTerm (every
 * character outside letters, digits, @ _ - and single spaces becomes a space)
 * and then matches it as a substring, so a full title with a dash, comma or
 * non-Latin text never matches itself. This returns the longest run of the
 * title that survives the cleaning unchanged, or "" when nothing does.
 */
export function journalAdminSearchTerm(title: string | null | undefined): string {
  const runs = (title ?? "")
    .split(/[^a-zA-Z0-9@_\- ]+| {2,}/)
    .map((run) => run.trim().slice(0, 80).trim())
    .filter(Boolean);
  return runs.reduce((best, run) => (run.length > best.length ? run : best), "");
}

/** Admin link for a published journal: filtered to its title when a searchable run exists. */
export function journalAdminHref(title: string | null | undefined): string {
  const term = journalAdminSearchTerm(title);
  return term ? `/admin/site-journals?status=published&q=${encodeURIComponent(term)}` : "/admin/site-journals?status=published";
}
