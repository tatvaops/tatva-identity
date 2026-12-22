import { createServerSupabase } from "@/lib/supabase/server";

/**
 * Number of files in a person's private vault, without loading the rows.
 * Returns null when the count could not be read (not configured or the query
 * failed), so callers never show an invented zero.
 */
export async function countProfileDocuments(profileId: string): Promise<number | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const { count, error } = await supabase
    .from("profile_documents")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", profileId);
  if (error) return null;
  return count ?? 0;
}
