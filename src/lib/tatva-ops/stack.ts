/**
 * Which TatvaOps stack this Identiti deployment talks to.
 *
 * Production uses PROD TatvaOps (opsapi) only when the Supabase project is the
 * production stack and TATVA_STACK is not forced to `dev`. Every other
 * deployment (local, preview, Dev, CI) stays on devopsapi.
 *
 * Human-set URL variables never choose the host, so a copied prod URL cannot
 * point Dev at PROD TatvaOps (and the reverse). A token from one stack must
 * never be sent to the other.
 */

export type TatvaStack = "prod" | "dev";

export const TATVA_DEV_API_ORIGIN = "https://devopsapi.withtatva.ai";
export const TATVA_PROD_API_ORIGIN = "https://opsapi.withtatva.ai";
/** TatvaOps web apps — links only, never API calls. */
export const TATVA_DEV_APP_ORIGIN = "https://devops.withtatva.ai";
export const TATVA_PROD_APP_ORIGIN = "https://ops.withtatva.ai";

/** Live Identiti Supabase project (Tokyo). */
export const PRODUCTION_SUPABASE_REF = "ridivwybxpmryutaublg";

export const PRODUCTION_WEB_HOSTS: ReadonlySet<string> = new Set([
  "tatva-identiti.vercel.app",
  "identiti.withtatva.ai",
]);

export const DEV_DEPLOYMENT_HOSTS: ReadonlySet<string> = new Set([
  "tatva-identity-dev.vercel.app",
]);

/** URL env vars people set by hand. They never choose the TatvaOps host. */
export const TATVA_URL_VARIABLES = [
  "TATVA_USERS_API_BASE_URL",
  "TATVA_VENDOR_API_BASE_URL",
  "TATVA_PM_USERS_API_BASE_URL",
  "TATVA_PM_PROJECTS_API_BASE_URL",
  "NEXT_PUBLIC_API_BASE_URL",
] as const;

type Env = Record<string, string | undefined>;

function hostOf(value: string | undefined): string {
  const raw = value?.trim() ?? "";
  if (!raw) return "";
  try {
    return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function supabaseProjectRef(url: string | null | undefined): string | null {
  const match = url?.trim().match(/^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/i);
  return match?.[1]?.toLowerCase() ?? null;
}

/** A Dev deployment's platform hostname: a known Dev host, or a first label that names dev. */
function isDevHost(host: string): boolean {
  if (!host) return false;
  if (DEV_DEPLOYMENT_HOSTS.has(host)) return true;
  const label = host.split(".")[0] ?? "";
  return /^dev/.test(label) || /-dev(?:-|$)/.test(label);
}

/** Is this the production deployment (runtime, database, platform), whatever TATVA_STACK says? */
function productionDeployment(env: Env): { ok: boolean; reason: string } {
  if (env.NODE_ENV !== "production") return { ok: false, reason: `NODE_ENV=${env.NODE_ENV ?? "unset"}` };
  const vercelEnv = (env.VERCEL_ENV ?? "").trim().toLowerCase();
  if (vercelEnv && vercelEnv !== "production") return { ok: false, reason: `VERCEL_ENV=${vercelEnv}` };

  const fromUrl = supabaseProjectRef(env.NEXT_PUBLIC_SUPABASE_URL);
  const fromEnv = (env.SUPABASE_PROJECT_REF ?? "").trim().toLowerCase();
  const ref = fromUrl || fromEnv || null;
  if (ref !== PRODUCTION_SUPABASE_REF) return { ok: false, reason: `database=${ref || "unset"}` };

  const vercelHost = hostOf(env.VERCEL_PROJECT_PRODUCTION_URL);
  if (vercelHost && isDevHost(vercelHost)) return { ok: false, reason: `vercel=${vercelHost}` };
  const appHost = hostOf(env.NEXT_PUBLIC_APP_ORIGIN);
  if (appHost && isDevHost(appHost)) return { ok: false, reason: `app=${appHost}` };

  return { ok: true, reason: `database=${ref}` };
}

/**
 * Why the deployment is on the stack it is on. `readyForProd` is true when the
 * deployment looks like production even if TATVA_STACK=dev holds it on devopsapi.
 */
export function explainTatvaStack(env: Env = process.env): {
  stack: TatvaStack;
  reason: string;
  readyForProd: boolean;
} {
  const production = productionDeployment(env);
  if ((env.TATVA_STACK ?? "").trim().toLowerCase() === "dev") {
    return { stack: "dev", reason: "TATVA_STACK=dev", readyForProd: production.ok };
  }
  if (!production.ok) return { stack: "dev", reason: production.reason, readyForProd: false };
  return { stack: "prod", reason: production.reason, readyForProd: true };
}

export function resolveTatvaStack(env: Env = process.env): TatvaStack {
  return explainTatvaStack(env).stack;
}

export function tatvaApiOrigin(stack: TatvaStack): string {
  return stack === "prod" ? TATVA_PROD_API_ORIGIN : TATVA_DEV_API_ORIGIN;
}

export function tatvaAppOrigin(stack: TatvaStack): string {
  return stack === "prod" ? TATVA_PROD_APP_ORIGIN : TATVA_DEV_APP_ORIGIN;
}

/** TatvaOps web origin for links on this deployment. */
export function currentTatvaOpsAppOrigin(env: Env = process.env): string {
  return tatvaAppOrigin(resolveTatvaStack(env));
}

/** Names (never values) of TatvaOps URL vars that point at a different host than `origin`. */
export function ignoredTatvaUrlVariables(env: Env, origin: string): string[] {
  const expected = hostOf(origin);
  return TATVA_URL_VARIABLES.filter((name) => {
    const host = hostOf(env[name]);
    return host !== "" && host !== expected;
  });
}

let announced = false;

/**
 * TatvaOps API origin for this deployment. Human-set TATVA_*_BASE_URL values are
 * ignored for host selection (they may still be listed in operator diagnostics).
 */
export function resolveTatvaApiBaseUrl(env: Env = process.env): string {
  const { stack, reason } = explainTatvaStack(env);
  const origin = tatvaApiOrigin(stack);
  if (env === process.env && !announced) {
    announced = true;
    console.info(`[tatva-stack] stack=${stack} reason=${reason} host=${origin}`);
    const ignored = ignoredTatvaUrlVariables(env, origin);
    if (ignored.length > 0) {
      console.warn(
        `[tatva-stack] ignoring ${ignored.join(", ")}: they name a different TatvaOps host than the ${stack} stack. Host follows the stack.`,
      );
    }
  }
  return origin;
}

export function tatvaIdentityIssuer(env: Env = process.env): string {
  return new URL(resolveTatvaApiBaseUrl(env)).hostname.toLowerCase();
}

/** Reset the once-per-process announce flag (tests only). */
export function resetTatvaStackAnnounceForTests() {
  announced = false;
}
