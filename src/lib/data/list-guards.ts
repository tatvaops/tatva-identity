/**
 * Pure guards shared by the public list loaders and the pages that call them:
 * URL parameter normalisation, the PostgREST "offset past the end" answer, and
 * the rule that a failed read is never stored by a data cache.
 */

/** Longest filter text any directory sends to the database. */
export const FILTER_MAX_LENGTH = 80;

/**
 * One URL search parameter as trimmed text. A repeated parameter (`?q=a&q=b`)
 * arrives as an array: the first value wins. Anything that is not text, or is
 * empty after trimming, is `undefined`.
 */
export function firstParam(value: unknown, maxLength = FILTER_MAX_LENGTH): string | undefined {
  const first: unknown = Array.isArray(value) ? value[0] : value;
  if (typeof first !== "string") return undefined;
  const text = first.trim().slice(0, maxLength).trim();
  return text || undefined;
}

/**
 * Filter text that is safe inside a PostgREST `or()` / `ilike` expression:
 * wildcard and grammar characters become spaces, capped at 80 characters.
 * Accepts whatever a page passes through (including an array) and never throws.
 */
export function sanitizeFilter(value?: unknown): string {
  const text = firstParam(value, 400);
  if (!text) return "";
  return text
    .replace(/[%_,.()"'\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, FILTER_MAX_LENGTH)
    .trim();
}

/**
 * PostgREST answers a counted `.range()` whose offset is beyond the last row
 * with HTTP 416 and code PGRST103. That is an empty page, not a failed read.
 */
export function isPastEndError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && (error as { code?: unknown }).code === "PGRST103");
}

/**
 * The real row count carried by a PGRST103 answer ("... but there are only 46
 * rows."), when it can be read. `undefined` when the wording is not recognised.
 */
export function pastEndTotal(error: unknown): number | undefined {
  if (!isPastEndError(error)) return undefined;
  const record = error as { details?: unknown; message?: unknown };
  for (const text of [record.details, record.message]) {
    if (typeof text !== "string") continue;
    const match = /\bonly (\d{1,9}) rows?\b/i.exec(text);
    if (match) return Number.parseInt(match[1], 10);
  }
  return undefined;
}

/** Thrown inside a data-cache callback so a failed read is not stored. */
export class DirectoryReadError extends Error {
  constructor() {
    super("directory read failed");
    this.name = "DirectoryReadError";
  }
}

type Failable = { meta: { error: string | null } };

/**
 * Wraps a loader for use inside `unstable_cache`: a result that carries an
 * error is thrown instead of returned. The cache stores only resolved values,
 * so one transient database error is not replayed to every visitor for the
 * whole revalidate window. Pair with {@link recoverFailedRead}.
 */
export function throwOnFailedRead<T extends Failable>(load: () => Promise<T>): () => Promise<T> {
  return async () => {
    const result = await load();
    if (result.meta.error) throw new DirectoryReadError();
    return result;
  };
}

/**
 * Turns the {@link DirectoryReadError} thrown through the cache back into the
 * ordinary failed result the pages expect. Any other error still propagates.
 */
export async function recoverFailedRead<T>(cached: Promise<T>, failed: () => T): Promise<T> {
  try {
    return await cached;
  } catch (error) {
    if (error instanceof DirectoryReadError) return failed();
    throw error;
  }
}
