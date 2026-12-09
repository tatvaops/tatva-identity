import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { resilientClientOptions } from "@/lib/supabase/client-options";
import { supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";

/** Cookie-less anon client for `unstable_cache` and other static cache scopes. */
export function createAnonSupabase(): SupabaseClient | null {
  const url = supabaseUrl();
  const key = supabaseAnonKey();
  if (!url || !key) return null;
  return createClient(url, key, resilientClientOptions());
}