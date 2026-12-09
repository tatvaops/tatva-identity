import { brandPublicHref } from "@/lib/domain/identiti-routes";

/** Rows per page on operator lists (people, organisations, projects, listings, posts, queues). */
export const ADMIN_PAGE_SIZE = 24;
/** Rows per page on the audit log, which is denser. */
export const ADMIN_AUDIT_PAGE_SIZE = 40;

const MAX_PAGE = 10_000;

type SearchParamValue = string | string[] | undefined;

function firstValue(raw: SearchParamValue) {
  return Array.isArray(raw) ? raw[0] : raw;
}

/** `?page=` as a positive integer; anything missing or malformed is page 1. */
export function parseAdminPage(raw: SearchParamValue): number {
  const value = Number.parseInt(firstValue(raw) ?? "", 10);
  if (!Number.isFinite(value) || value < 1) return 1;
  return Math.min(value, MAX_PAGE);
}

/** `?q=` trimmed and bounded. The loaders still sanitise it with adminSearchTerm before querying. */
export function parseAdminQuery(raw: SearchParamValue): string {
  return (firstValue(raw) ?? "").trim().slice(0, 120);
}

/**
 * `?create=` from overview quick-publish links.
 * Truthy values open the matching create panel even when the directory already has rows.
 */
export function parseAdminCreateIntent(
  raw: SearchParamValue,
  matches: readonly string[] = ["1", "true", "yes"],
): boolean {
  const value = (firstValue(raw) ?? "").trim().toLowerCase();
  if (!value) return false;
  return matches.includes(value);
}

/** `?visibility=` for directory tables: all (default), hidden, or visible. */
export function parseAdminVisibility(raw: SearchParamValue): "all" | "hidden" | "visible" {
  const value = (firstValue(raw) ?? "").trim().toLowerCase();
  if (value === "hidden" || value === "visible") return value;
  return "all";
}

/** `?state=` for job/gig tables: all (default), open, closed, or taken_down. */
export function parseAdminListingState(raw: SearchParamValue): "all" | "open" | "closed" | "taken_down" {
  const value = (firstValue(raw) ?? "").trim().toLowerCase();
  if (value === "open" || value === "closed" || value === "taken_down") return value;
  return "all";
}

/** `?verified=` for projects: all (default), yes, or no. */
export function parseAdminVerifiedFilter(raw: SearchParamValue): "all" | "yes" | "no" {
  const value = (firstValue(raw) ?? "").trim().toLowerCase();
  if (value === "yes" || value === "true" || value === "1") return "yes";
  if (value === "no" || value === "false" || value === "0") return "no";
  return "all";
}

/** `?source=` for directories: all (default), live records, or demonstration seed rows. */
export function parseAdminSource(raw: SearchParamValue): "all" | "live" | "demo" {
  const value = (firstValue(raw) ?? "").trim().toLowerCase();
  if (value === "live" || value === "demo") return value;
  return "all";
}

/** Build an admin list URL keeping optional filters; omits empty / default values. */
export function adminFilterHref(
  base: string,
  params: Readonly<Record<string, string | undefined>>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    search.set(key, value);
  }
  const query = search.toString();
  return query ? `${base}?${query}` : base;
}

/** Inclusive PostgREST range for a 1-based page. */
export function adminPageRange(page: number, pageSize: number): { from: number; to: number } {
  const safePage = Number.isFinite(page) && page >= 1 ? Math.min(Math.floor(page), MAX_PAGE) : 1;
  const from = (safePage - 1) * pageSize;
  return { from, to: from + pageSize - 1 };
}

export function adminPageCount(total: number, pageSize: number): number {
  if (!Number.isFinite(total) || total <= 0) return 1;
  return Math.max(1, Math.ceil(total / pageSize));
}

/**
 * Link to another page of an admin list, keeping the other query params
 * (search, status, the other list's page). Page 1 drops the page param so
 * the canonical list URL stays stable.
 */
export function adminPageHref(
  base: string,
  params: Readonly<Record<string, string | undefined>>,
  pageParam: string,
  page: number,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key === pageParam || value === undefined || value === "") continue;
    search.set(key, value);
  }
  if (page > 1) search.set(pageParam, String(page));
  const query = search.toString();
  return query ? `${base}?${query}` : base;
}

/**
 * The pending verification queue is worked oldest-first so the longest
 * waiting requests are never pushed off the first page. Decided and declined
 * history reads newest-first.
 */
export function verificationQueueAscending(status: string): boolean {
  return status === "pending";
}

/** Public page for an organisation row, whatever passport_kind the database returns. */
export function adminOrganisationPublicHref(kind: string | null | undefined, slug: string): string {
  const normalised = kind === "service_brand" || kind === "product_brand" ? kind : "other";
  return brandPublicHref(normalised, slug);
}
