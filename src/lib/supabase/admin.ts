import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/supabase/env";
import { resilientClientOptions } from "@/lib/supabase/client-options";

export function createAdminSupabase() {
  const url = supabaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    ...resilientClientOptions(),
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
