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

/**
 * The `ref` and `role` claims of a Supabase JWT, or null when `token` is not a JWT
 * (an sb_secret_ key, say). Read, not verified: only for matching a key to a project.
 */
function jwtClaims(token: string | null | undefined): { ref: string | null; role: string | null } | null {
  if (!token) return null;
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json: unknown = JSON.parse(atob(padded));
    if (!json || typeof json !== "object" || Array.isArray(json)) return null;
    const { ref, role } = json as { ref?: unknown; role?: unknown };
    return { ref: typeof ref === "string" ? ref : null, role: typeof role === "string" ? role : null };
  } catch {
    return null;
  }
}

export function jwtProjectRef(token: string | null | undefined): string | null {
  return jwtClaims(token)?.ref ?? null;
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

/**
 * Whether SUPABASE_SERVICE_ROLE_KEY can be used against the project supabaseUrl()
 * resolves to. For readiness checks: it names the case, never the key.
 * - "ok": supabaseServiceRoleKey() returns the key.
 * - "missing": not set, or only whitespace.
 * - "not_a_jwt": the key carries no project ref (the new sb_secret_ format, or
 *   anything else that is not a JWT) while the URL names a hosted project.
 * - "other_project": a JWT issued for another project, such as the retired one
 *   once its URL is mapped to the active project.
 * - "not_service_role": a JWT for this project with another role or none, such
 *   as its anon key, which cannot create users or start sessions.
 */
export type ServiceRoleKeyStatus = "ok" | "missing" | "other_project" | "not_a_jwt" | "not_service_role";

/** `key` as set in the environment, `url` as supabaseUrl() resolves it. */
type ServiceRoleKeyInput = { key: string | null | undefined; url: string | null };

/** This deployment's key and project: what supabaseServiceRoleKey() and serviceRoleKeyStatus() both check. */
function deploymentServiceRoleKey(): ServiceRoleKeyInput {
  return { key: process.env.SUPABASE_SERVICE_ROLE_KEY, url: supabaseUrl() };
}

function checkServiceRoleKey({ key: raw, url }: ServiceRoleKeyInput): { status: ServiceRoleKeyStatus; key: string | null } {
  const key = raw?.trim() || null;
  if (!key) return { status: "missing", key: null };
  const claims = jwtClaims(key);
  const ref = claims?.ref ?? null;
  // Same ref: a key for this project. A URL with no project ref (a local stack) takes a key without one, as before.
  if (ref !== projectRefFromUrl(url)) return { status: ref ? "other_project" : "not_a_jwt", key: null };
  // A JWT for any role but service_role (the anon key pasted by mistake, say) cannot create users or start sessions.
  // A key that is not a JWT has no role to check: a local stack's own key passes, as before.
  if (claims !== null && claims.role !== "service_role") return { status: "not_service_role", key: null };
  return { status: "ok", key };
}

/** Pure given `input`; by default this deployment's key and project, checked exactly as supabaseServiceRoleKey() checks them. */
export function serviceRoleKeyStatus(input: ServiceRoleKeyInput = deploymentServiceRoleKey()): ServiceRoleKeyStatus {
  return checkServiceRoleKey(input).status;
}

/**
 * Service-role calls only with the service_role key issued for the project we are
 * calling (serviceRoleKeyStatus() is "ok").
 */
export function supabaseServiceRoleKey(): string | null {
  return checkServiceRoleKey(deploymentServiceRoleKey()).key;
}

/**
 * True when this deployment can start member sessions. createWhatsAppSession needs
 * the project URL, the anon key and a usable service-role key, so this asks for all
 * three. The sign-in pause (signInChannel), /api/health and createWhatsAppSession
 * itself use it, so the page, the routes and the session step never disagree.
 */
export function sessionsConfigured(): boolean {
  return Boolean(supabaseUrl() && supabaseAnonKey() && supabaseServiceRoleKey());
}
