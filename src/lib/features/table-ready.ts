import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createAnonSupabase } from "@/lib/supabase/anon";

/**
 * Is a feature's table there yet? Features whose migration may not be applied
 * ask this before they show anything, so a missing table means the page looks
 * exactly as it did before, with no buttons and no error banners.
 *
 * Probed with the cookie-less anon client and cached for five minutes. A
 * missing table is a stable answer and is cached. Any other failure throws, so
 * it is never stored, and counts as "not ready" for that request only.
 */

export const TABLE_READY_TAG = "table-ready";

export type TableProbe = "ready" | "missing" | "transient";

/** What one probe's error says about the table. */
export function tableProbeResult(error: { code?: string | null } | null | undefined): TableProbe {
  if (!error) return "ready";
  // The table is there; the anonymous probe just may not read it.
  if (error.code === "42501") return "ready";
  // Postgres "undefined table", or PostgREST "not in the schema cache".
  if (error.code === "42P01" || error.code === "PGRST205") return "missing";
  return "transient";
}

const probeTable = unstable_cache(
  async (table: string): Promise<boolean> => {
    const supabase = createAnonSupabase();
    if (!supabase) return false;
    const { error } = await supabase.from(table).select("id").limit(0);
    const result = tableProbeResult(error);
    if (result === "transient") throw new Error(`${table} readiness probe failed: ${error?.message ?? "unknown error"}`);
    return result === "ready";
  },
  ["table-ready"],
  { revalidate: 300, tags: [TABLE_READY_TAG] },
);

/** True when the table exists. Memoised per request; fails closed. */
export const tableReady = cache(async function tableReady(table: string): Promise<boolean> {
  try {
    return await probeTable(table);
  } catch {
    return false;
  }
});
