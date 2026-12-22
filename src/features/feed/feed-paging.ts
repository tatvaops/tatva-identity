/**
 * Paging rules for the feed. Pure.
 *
 * The feed reads one page and then drops authors the viewer has blocked or
 * muted, so a page that is not the last can hold fewer rows than the page
 * size. The exact total, when the read returned one, is therefore the only
 * reliable signal that another page exists.
 */
export function feedHasMore({
  page,
  pageSize,
  total,
  rowCount,
}: {
  page: number;
  pageSize: number;
  /** Exact number of posts across all pages, when known. */
  total?: number | null;
  /** Rows on this page after filtering. */
  rowCount: number;
}): boolean {
  if (typeof total === "number" && Number.isFinite(total)) return page * pageSize < total;
  return rowCount === pageSize;
}

/**
 * True when `page` starts at or after the last post. The database answers such
 * a range with an error rather than an empty page, so a failed read of a later
 * page is checked against the total before it is reported as an outage.
 */
export function feedPageBeyondTotal({
  page,
  pageSize,
  total,
}: {
  page: number;
  pageSize: number;
  total?: number | null;
}): boolean {
  if (typeof total !== "number" || !Number.isFinite(total)) return false;
  return page > 1 && (page - 1) * pageSize >= total;
}

/**
 * An empty page past the first is the end of the list, not an empty network. When the total is
 * known it decides: a page whose authors are all blocked or muted has no rows either, and posts
 * can still follow it.
 */
export function feedPastEnd({
  page,
  pageSize,
  rowCount,
  total,
}: {
  page: number;
  pageSize: number;
  rowCount: number;
  total?: number | null;
}): boolean {
  if (page <= 1 || rowCount > 0) return false;
  if (typeof total === "number" && Number.isFinite(total)) return feedPageBeyondTotal({ page, pageSize, total });
  return true;
}

/** True when posts exist on this page but every one was dropped for a blocked or muted account. */
export function feedPageAllHidden({
  page,
  pageSize,
  rowCount,
  total,
}: {
  page: number;
  pageSize: number;
  rowCount: number;
  total?: number | null;
}): boolean {
  if (rowCount > 0 || typeof total !== "number" || !Number.isFinite(total)) return false;
  return (Math.max(1, page) - 1) * pageSize < total;
}
