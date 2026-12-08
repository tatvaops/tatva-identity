/**
 * Production still has the retired project in its environment. That host does
 * not resolve, so every page query fails closed. Public reads follow the
 * project that does answer until the hosting environment is updated.
 * The replacement anon key is the public client key.
 */
const RETIRED_PROJECT_REF = "kujygjzfcolbjkhsxarj";
const ACTIVE_URL = "https://ridivwybxpmryutaublg.supabase.co";
const ACTIVE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJpZGl2d3lieHBtcnl1dGF1YmxnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNDE3NDgsImV4cCI6MjA5MDYxNzc0OH0.6w1nc0ucpVM4shptaPv0XMLiKrpxlb00_aO1MRRaOic";

function projectRefFromUrl(url: string | null | undefined): string | null {
  const match = url?.trim().match(/^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/);
  return match?.[1] ?? null;
}

export function jwtProjectRef(token: string | null | undefined): string | null {
  if (!token) return null;
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json = JSON.parse(atob(padded)) as { ref?: unknown };
    return typeof json.ref === "string" ? json.ref : null;
  } catch {
    return null;
  }
}

export function supabaseUrl(): string | null {
  const configured = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || null;
  if (projectRefFromUrl(configured) === RETIRED_PROJECT_REF) return ACTIVE_URL;
  return configured;
}

export function supabaseAnonKey(): string | null {
  const configured = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || null;
  const url = supabaseUrl();
  if (projectRefFromUrl(url) && projectRefFromUrl(url) === jwtProjectRef(configured)) return configured;
  if (projectRefFromUrl(url) === projectRefFromUrl(ACTIVE_URL)) return ACTIVE_ANON_KEY;
  return configured;
}

export function supabaseConfigured(): boolean {
  return Boolean(supabaseUrl() && supabaseAnonKey());
}

/** Service-role calls only when the key was issued for the project we are calling. */
export function supabaseServiceRoleKey(): string | null {
  const configured = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;
  if (!configured) return null;
  if (jwtProjectRef(configured) !== projectRefFromUrl(supabaseUrl())) return null;
  return configured;
}
