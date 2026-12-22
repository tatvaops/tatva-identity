/**
 * Pure pager arithmetic for PageNav. No framework imports, so it runs under `tsx --test`.
 */

/** Public lists stop at this page (mirrors MAX_PAGE in src/lib/data/query.ts). */
export const PAGER_MAX_PAGE = 500;

/**
 * How many pages a list has, or null when it cannot be known (no record count or page size).
 * Never less than the page being shown, so a stale count cannot read "Page 3 of 2", and never
 * more than the last page a visitor can actually open.
 */
export function pageCount(input: {
  page: number;
  total?: number | null;
  pageSize?: number | null;
  maxPage?: number;
}): number | null {
  const { page, total, pageSize, maxPage = PAGER_MAX_PAGE } = input;
  if (typeof total !== "number" || !Number.isFinite(total) || total < 0) return null;
  if (typeof pageSize !== "number" || !Number.isFinite(pageSize) || pageSize < 1) return null;
  const pages = Math.max(1, Math.ceil(total / Math.floor(pageSize)));
  return Math.max(Math.min(pages, maxPage), Math.max(1, Math.floor(page)));
}

/**
 * True when the page starts after the last record, as an old link can. Nothing is listed there:
 * the pager has no true "of N" to print, and Previous would usually open another empty page.
 * An unknown total or page size proves nothing, so it is not past the end.
 */
export function pagePastEnd(input: { page: number; total?: number | null; pageSize?: number | null }): boolean {
  const { page, total, pageSize } = input;
  if (typeof total !== "number" || !Number.isFinite(total) || total < 0) return false;
  if (typeof pageSize !== "number" || !Number.isFinite(pageSize) || pageSize < 1) return false;
  return page > 1 && (Math.floor(page) - 1) * Math.floor(pageSize) >= total;
}

/**
 * The address of one page of a list, with the filters in use. Filters that are not set are left
 * out, and so is the page number on page 1, so the first page has a single address.
 */
export function listPageHref(path: string, filters: Record<string, string | undefined> = {}, page = 1): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/** "1 result" / "53 results" / "1,20,000 results" (Indian digit grouping, as elsewhere on the site). */
export function resultCountLabel(total: number): string {
  return `${total.toLocaleString("en-IN")} ${total === 1 ? "result" : "results"}`;
}
