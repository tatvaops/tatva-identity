/**
 * Read helpers for the feed loader. Pure: the actual query is passed in.
 *
 * A read either yields rows or null. Null means "the read failed" and is kept
 * apart from an empty array, so an outage is never published as an empty feed.
 */

export type PageRead<T> = (from: number, to: number) => Promise<T[] | null>;

/** Run a read, and once more if it failed. A single slow or dropped request should not take the feed down. */
export async function readWithRetry<T>(read: () => Promise<T[] | null>, attempts = 2): Promise<T[] | null> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const result = await read().catch(() => null);
    if (result) return result;
  }
  return null;
}

/**
 * Page through a newest-first table until `want` rows pass `keep`, the rows
 * run out, or `maxPages` is reached. Filtering happens per page, so rows that
 * are dropped (demonstration records) cannot use up the window and push real
 * rows out. Returns null when any page fails.
 */
export async function collectKept<T>(options: {
  readPage: PageRead<T>;
  keep: (row: T) => boolean;
  want: number;
  pageSize: number;
  maxPages: number;
}): Promise<T[] | null> {
  const { readPage, keep, want, pageSize, maxPages } = options;
  const kept: T[] = [];
  for (let page = 0; page < maxPages && kept.length < want; page += 1) {
    const from = page * pageSize;
    const rows = await readWithRetry(() => readPage(from, from + pageSize - 1));
    if (!rows) return null;
    for (const row of rows) if (keep(row)) kept.push(row);
    if (rows.length < pageSize) break;
  }
  return kept;
}
