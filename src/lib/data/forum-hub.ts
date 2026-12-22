import { createServerSupabase } from "@/lib/supabase/server";
import { logEvent } from "@/lib/observability/log";
import { listFail, listOk, unconfiguredList, type ListResult } from "@/lib/data/query";

/**
 * The two enrichment reads of the /forums hub, with their outcome. The hub
 * prints totals ("35 brands and products are listed", "Discussions 2"), so a
 * read that failed must be told apart from one that returned no rows: a short
 * list would otherwise be stated as the whole catalogue.
 */

export type ForumHubProductRow = Record<string, unknown> & { id: string; slug: string; organisation_id: string; name: string };

export type ForumHubLinkRow = {
  entity_type: string;
  entity_id: string;
  brand_id: string | null;
  product_id: string | null;
  forum_hub_id: string | null;
  forum_thread_id: string | null;
  thread_slug: string | null;
  canonical_url: string | null;
  status: string;
};

function fail<T>(loader: string, code: string | null | undefined): ListResult<T> {
  logEvent("error", "db.query_failed", { loader, error_code: code ?? null });
  return listFail<T>();
}

/** Every listed brand product, A to Z. Same rows as listAllBrandProducts, plus whether the read worked. */
export async function listForumHubProducts(): Promise<ListResult<ForumHubProductRow>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  try {
    const { data, error } = await supabase.from("brand_products").select("*").order("name");
    if (error) return fail("listForumHubProducts", error.code);
    return listOk((data ?? []) as ForumHubProductRow[]);
  } catch {
    return fail("listForumHubProducts", null);
  }
}

/** Forum links for brands and products, newest first. Same rows as listForumLinks, plus whether the read worked. */
export async function listForumHubLinks(): Promise<ListResult<ForumHubLinkRow>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  try {
    const { data, error } = await supabase
      .from("forum_entity_links")
      .select("entity_type, entity_id, brand_id, product_id, forum_hub_id, forum_thread_id, thread_slug, canonical_url, status")
      .order("updated_at", { ascending: false });
    if (error) return fail("listForumHubLinks", error.code);
    return listOk((data ?? []) as ForumHubLinkRow[]);
  } catch {
    return fail("listForumHubLinks", null);
  }
}

/** The first failed read among the hub's loaders, or null when all of them worked. */
export function firstFailedRead(results: ReadonlyArray<{ meta: { error: string | null } }>): string | null {
  for (const result of results) if (result.meta.error) return result.meta.error;
  return null;
}
