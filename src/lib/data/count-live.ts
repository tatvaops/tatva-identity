import type { SupabaseClient } from "@supabase/supabase-js";
import { createAnonSupabase } from "@/lib/supabase/anon";
import { createServerSupabase } from "@/lib/supabase/server";
import { seedIdExclusionFilters } from "@/lib/domain/sample-records";

/**
 * Live counts for public numbers. Server only: it reads through the signed-in
 * member's own client (RLS applies; never the service role), or the cookie-less
 * anon client inside cached scopes.
 *
 * Demonstration rows never count. Seeded ids are left out with uuid ranges
 * (seedIdExclusionFilters), because Postgres has no LIKE for uuid columns:
 * `.not("id", "like", DEMO_RECORD_ID_LIKE)` fails with error 42883 on every
 * table keyed by uuid.
 *
 * The result is a number, or null when it is unknown: Supabase is not
 * configured, the read failed, or the request threw. Callers show nothing for
 * null (pair with formatCountLine), never a zero.
 */

/** Filters ANDed onto the count, in PostgREST terms. Column names are the table's own. */
export type CountLiveFilters = Readonly<{
  /** column = value */
  eq?: Readonly<Record<string, string | number | boolean>>;
  /** column <> value */
  neq?: Readonly<Record<string, string | number | boolean>>;
  /** column IS NULL (null), IS TRUE or IS FALSE */
  is?: Readonly<Record<string, boolean | null>>;
  /** column IS NOT NULL */
  notNull?: readonly string[];
  /** column IN (values) */
  in?: Readonly<Record<string, readonly (string | number)[]>>;
  /** Raw PostgREST or-groups, each ANDed with the rest, for example "seats.is.null,seats.gt.0". */
  or?: readonly string[];
}>;

export type CountLiveOptions = Readonly<{
  /** Use the cookie-less anon client, for `unstable_cache` and other static scopes. */
  anon?: boolean;
  /** The table's id column, when it is not `id`. */
  idColumn?: string;
}>;

/**
 * Exact head count of live (non-demonstration) rows the reader can see.
 *
 *   const openJobs = await countLive("job_posts", { is: { closed_at: null } });
 *   formatCountLine(openJobs, "open job"); // "12 open jobs", or null
 */
export async function countLive(
  table: string,
  filters: CountLiveFilters = {},
  options: CountLiveOptions = {},
): Promise<number | null> {
  // Outside the try: reading cookies can throw Next's own render signals, which must propagate.
  const supabase: SupabaseClient | null = options.anon ? createAnonSupabase() : await createServerSupabase();
  if (!supabase) return null;
  try {
    let q = supabase.from(table).select("id", { count: "exact", head: true });
    for (const group of seedIdExclusionFilters(options.idColumn ?? "id")) q = q.or(group);
    for (const [column, value] of Object.entries(filters.eq ?? {})) q = q.eq(column, value);
    for (const [column, value] of Object.entries(filters.neq ?? {})) q = q.neq(column, value);
    for (const [column, value] of Object.entries(filters.is ?? {})) q = q.is(column, value);
    for (const column of filters.notNull ?? []) q = q.not(column, "is", null);
    for (const [column, values] of Object.entries(filters.in ?? {})) q = q.in(column, [...values]);
    for (const group of filters.or ?? []) q = q.or(group);
    const { count, error } = await q;
    if (error || typeof count !== "number" || !Number.isFinite(count) || count < 0) return null;
    return count;
  } catch {
    return null;
  }
}
