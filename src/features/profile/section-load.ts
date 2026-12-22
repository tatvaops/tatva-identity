import type { QueryMeta } from "@/lib/types/identity";

/**
 * How one secondary section of a person page should render.
 * - "failed": the read failed, so nothing is known. Say so; never show an empty state.
 * - "ready": rows to show.
 * - "empty": the read succeeded and there is genuinely nothing.
 * - "withheld": the person's privacy settings hide this section from this viewer.
 */
export type SectionState = "failed" | "ready" | "empty" | "withheld";

type LoadedList = { data: readonly unknown[]; meta: QueryMeta };

/** A list read that did not complete: an error, or no data source to read from. */
export function loadFailed(meta: QueryMeta): boolean {
  return Boolean(meta.error) || !meta.configured;
}

/**
 * `allowed` is the privacy decision for this viewer. It wins over everything:
 * a withheld section never reports a failure, so it cannot hint that data exists.
 */
export function sectionState(result: LoadedList, allowed = true): SectionState {
  if (!allowed) return "withheld";
  if (loadFailed(result.meta)) return "failed";
  return result.data.length > 0 ? "ready" : "empty";
}

/** True when any listed section failed: page-level summaries are then incomplete. */
export function anySectionFailed(failed: Readonly<Record<string, boolean | undefined>> | undefined): boolean {
  return failed ? Object.values(failed).some(Boolean) : false;
}

/**
 * Whether to render an empty section's box at all. Visitors never get a wall of
 * "nothing yet" boxes; the owner keeps the prompt that tells them what to add.
 */
export function showEmptySection(isOwner: boolean): boolean {
  return isOwner;
}

/**
 * Human names of the failed sections, in the order of `labels`. Only keys present in
 * `labels` are named, so a summary can list just the sections it actually draws on.
 */
export function failedSectionNames<K extends string>(
  failed: Readonly<Partial<Record<K, boolean | undefined>>> | undefined,
  labels: Readonly<Partial<Record<K, string>>>,
): string[] {
  if (!failed) return [];
  return (Object.keys(labels) as K[]).filter((key) => failed[key]).map((key) => labels[key] as string);
}

/** "a", "a and b", "a, b and c". */
export function humanList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Query marker set by a section's Retry. A retry re-render is the same visit, not a new profile view. */
export const RETRY_PARAM = "retry";

export function isRetryRender(searchParams: Readonly<Record<string, string | string[] | undefined>> | undefined): boolean {
  const value = searchParams?.[RETRY_PARAM];
  return Array.isArray(value) ? value.length > 0 : Boolean(value);
}

/** Same path and query with a fresh retry marker, so the navigation is never served from a cached render. */
export function retryHref(pathname: string, search: string, stamp: number): string {
  const params = new URLSearchParams(search);
  params.set(RETRY_PARAM, String(stamp));
  return `${pathname}?${params.toString()}`;
}

/** The address without the retry marker, for tidying the address bar after a retry. */
export function withoutRetryParam(pathname: string, search: string): string {
  const params = new URLSearchParams(search);
  params.delete(RETRY_PARAM);
  const rest = params.toString();
  return rest ? `${pathname}?${rest}` : pathname;
}
