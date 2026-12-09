import { createClient } from "@supabase/supabase-js";
import { supabaseServiceRoleKey, supabaseUrl } from "@/lib/supabase/env";
import { resilientClientOptions } from "@/lib/supabase/client-options";

export function createAdminSupabase() {
  const url = supabaseUrl();
  const key = supabaseServiceRoleKey();
  if (!url || !key) return null;
  return createClient(url, key, {
    ...resilientClientOptions(),
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
