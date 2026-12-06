import { createClient } from "@supabase/supabase-js";
import { supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";
import { resilientClientOptions } from "@/lib/supabase/client-options";

/**
 * A cheap, real round trip to the database through the public API, as the
 * anonymous role. Used by /api/health (uptime monitoring) and by the daily
 * keep-alive cron, which keeps a free-plan Supabase project from being paused
 * for inactivity. Returns only booleans and a latency: never data or secrets.
 */
export type DatabaseProbe = {
  configured: boolean;
  reachable: boolean;
  latencyMs: number | null;
  error: "not_configured" | "unreachable" | "query_failed" | null;
};

export async function probeDatabase(timeoutMs = 5000): Promise<DatabaseProbe> {
  const url = supabaseUrl();
  const key = supabaseAnonKey();
  if (!url || !key) return { configured: false, reachable: false, latencyMs: null, error: "not_configured" };
  const client = createClient(url, key, {
    ...resilientClientOptions(timeoutMs),
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const started = Date.now();
  try {
    // platform_settings is a one-row table readable by anyone (the demo-data switch).
    const { error } = await client.from("platform_settings").select("id").limit(1);
    const latencyMs = Date.now() - started;
    if (error) return { configured: true, reachable: true, latencyMs, error: "query_failed" };
    return { configured: true, reachable: true, latencyMs, error: null };
  } catch {
    return { configured: true, reachable: false, latencyMs: null, error: "unreachable" };
  }
}
