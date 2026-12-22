import { loadFailed } from "@/features/company/company-record";

/*
 * Which secondary reads of a brand or product page failed. A failed read comes back as
 * an empty list (or no item), which is not the same as nothing on record: the views use
 * this map to show a "couldn't load" notice instead of an empty state, and to leave the
 * matching figure out of the header strip.
 */

export type BrandSectionKey = "projects" | "performance" | "strengths" | "videos" | "people" | "products" | "uses";

export type BrandSectionFailures = Partial<Record<BrandSectionKey, boolean>>;

type LoadMeta = { configured: boolean; error: string | null };

export function brandSectionFailures(
  results: Partial<Record<BrandSectionKey, { meta: LoadMeta }>>,
): BrandSectionFailures {
  const failures: BrandSectionFailures = {};
  for (const [key, result] of Object.entries(results) as [BrandSectionKey, { meta: LoadMeta } | undefined][]) {
    if (result && loadFailed(result.meta)) failures[key] = true;
  }
  return failures;
}

/**
 * How a single-record read ended. "missing" is a real 404 (the read succeeded and found
 * nothing); "failed" must never be shown as one.
 */
export function itemReadState(result: { data: unknown; meta: LoadMeta }): "ready" | "missing" | "failed" {
  if (result.meta.error || !result.meta.configured) return "failed";
  return result.data ? "ready" : "missing";
}
