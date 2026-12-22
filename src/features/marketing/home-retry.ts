/**
 * Read helpers for the landing page. Pure: the loaders are passed in, so the
 * rules can be tested without a database.
 */

type Listed = { data: unknown[]; meta: { error?: string | null } };

/** True when a list read failed outright (an error and no rows). */
export function failedRead(result: Listed): boolean {
  return Boolean(result.meta.error) && result.data.length === 0;
}

/**
 * The cached read answers first. A failed read is never stored by the shared
 * cache, but this request still gets it back, so the live query gets one attempt.
 * If that fails too, the failed result is returned and the page leaves the
 * shelf out; nothing here throws.
 */
export async function cachedThenLive<T extends Listed>(
  cached: () => Promise<T>,
  live: () => Promise<T>,
  fallback: T,
): Promise<T> {
  let first: T;
  try {
    first = await cached();
  } catch {
    first = fallback;
  }
  if (!failedRead(first)) return first;
  try {
    return await live();
  } catch {
    return first;
  }
}

/**
 * Posts for the home shelf. A signed-in viewer's blocked and muted authors are
 * filtered after the page is read, so a few extra rows are requested and the
 * shelf is cut back to its size here.
 */
export const HOME_POSTS_SHOWN = 3;

export function homePostsPageSize(viewerId: string | null | undefined): number {
  return viewerId ? HOME_POSTS_SHOWN * 2 : HOME_POSTS_SHOWN;
}
