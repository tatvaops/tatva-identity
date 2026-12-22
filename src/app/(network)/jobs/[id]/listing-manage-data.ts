import { createAnonSupabase } from "@/lib/supabase/anon";
import { createServerSupabase } from "@/lib/supabase/server";
import { countApplicationStages, type ApplicationStageCounts } from "@/lib/domain/application-lifecycle";

/*
 * Facts the job and gig pages show to the people who manage a listing. The gig
 * routes import this module too, so the two pages read them the same way.
 */

type ListingKind = "job" | "gig";

const TABLES = {
  job: { posts: "job_posts", applications: "job_applications", listingColumn: "job_id" },
  gig: { posts: "gig_posts", applications: "gig_applications", listingColumn: "gig_id" },
} as const;

/**
 * Applications per stage for one listing, read as the signed-in manager so the
 * row rules decide what is counted. Null when the read fails or comes back
 * capped (a partial count would be a wrong one): the panel then shows no numbers.
 */
export async function readListingStageCounts(kind: ListingKind, listingId: string): Promise<ApplicationStageCounts | null> {
  try {
    const supabase = await createServerSupabase();
    if (!supabase) return null;
    const table = TABLES[kind];
    const { data, error, count } = await supabase
      .from(table.applications)
      .select("status", { count: "exact" })
      .eq(table.listingColumn, listingId);
    if (error || !data) return null;
    if (typeof count === "number" && count > data.length) return null;
    return countApplicationStages(data.map((row) => String((row as { status?: unknown }).status ?? "")));
  } catch {
    return null;
  }
}

/**
 * Whether a signed-out visitor can open this listing. Staff of the organisation
 * can still read a listing the platform took down (or one of a hidden
 * organisation), but the public, its share link and the poster route cannot.
 * Read with the cookie-less anon client, the way the poster route reads it.
 * Null when the read fails, so nothing is claimed either way.
 */
export async function readListingPubliclyVisible(kind: ListingKind, listingId: string): Promise<boolean | null> {
  try {
    const supabase = createAnonSupabase();
    if (!supabase) return null;
    const { data, error } = await supabase.from(TABLES[kind].posts).select("id").eq("id", listingId).maybeSingle();
    if (error) return null;
    return Boolean(data);
  } catch {
    return null;
  }
}
