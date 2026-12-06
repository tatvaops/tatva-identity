/**
 * Who may use the operations console.
 *
 * The console writes with the service role, so access must fail closed:
 *
 *  1. A row in `platform_admins` always grants access. Nothing here revokes one.
 *  2. A profile id listed in PLATFORM_ADMIN_USER_IDS is inserted into
 *     `platform_admins` the first time that person opens /admin. Ids never
 *     change hands, so this is the recommended way to bootstrap.
 *  3. A handle listed in PLATFORM_ADMIN_HANDLES bootstraps the FIRST operator
 *     only (while `platform_admins` is empty). Handles are chosen by their
 *     owners and can change, so they are not trusted once an operator exists.
 *  4. Open mode (every signed-in account is an operator) is a local-development
 *     convenience. It needs an explicit PLATFORM_ADMIN_OPEN=true and is refused
 *     by every production build, whatever the variable says.
 */

type Env = Record<string, string | undefined>;

function splitEnv(name: string, env: Env) {
  return (env[name] ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function normalizeOperatorHandle(handle: string | null | undefined) {
  return (handle ?? "").trim().replace(/^@/, "").toLowerCase();
}

export function bootstrapAdminHandles(env: Env = process.env) {
  return splitEnv("PLATFORM_ADMIN_HANDLES", env).map(normalizeOperatorHandle).filter(Boolean);
}

export function bootstrapAdminUserIds(env: Env = process.env) {
  return splitEnv("PLATFORM_ADMIN_USER_IDS", env).map((id) => id.toLowerCase());
}

/** `next build` output, on any host. Vercel sets this for production and preview deployments alike. */
function isProductionRuntime(env: Env) {
  return env.NODE_ENV === "production";
}

function openModeRequested(env: Env) {
  const raw = (env.PLATFORM_ADMIN_OPEN ?? "").trim().toLowerCase();
  return raw === "true" || raw === "1" || raw === "on";
}

/**
 * True only when open mode was explicitly requested AND this is not a
 * production build. Unset, any other value, or any production build is closed.
 */
export function isPlatformAdminOpenToSignedIn(env: Env = process.env) {
  return openModeRequested(env) && !isProductionRuntime(env);
}

/** Open mode was requested but refused because this is a production build. For operator diagnostics only. */
export function isPlatformAdminOpenIgnored(env: Env = process.env) {
  return openModeRequested(env) && isProductionRuntime(env);
}

/** Listed by immutable profile id. Always honoured. */
export function isBootstrapAdminById(userId: string | null | undefined, env: Env = process.env) {
  if (!userId) return false;
  return bootstrapAdminUserIds(env).includes(userId.toLowerCase());
}

/** Listed by handle. Only honoured for first-operator bootstrap; see `mayBootstrapOperator`. */
export function isBootstrapAdminByHandle(handle: string | null | undefined, env: Env = process.env) {
  const normalized = normalizeOperatorHandle(handle);
  return Boolean(normalized && bootstrapAdminHandles(env).includes(normalized));
}

/**
 * Should this signed-in person be inserted into `platform_admins`?
 * `existingOperatorCount` is the current number of rows in that table, or null
 * when it could not be read (treated as "operators exist", so it fails closed).
 */
export function mayBootstrapOperator(
  input: { userId: string; handle?: string | null; existingOperatorCount: number | null },
  env: Env = process.env,
) {
  if (isBootstrapAdminById(input.userId, env)) return true;
  if (input.existingOperatorCount !== 0) return false;
  return isBootstrapAdminByHandle(input.handle, env);
}

/**
 * A handle that is listed for operator bootstrap must not be claimable by
 * someone who is not already an operator, otherwise taking the handle could
 * take the console.
 */
export function isReservedOperatorHandle(handle: string | null | undefined, env: Env = process.env) {
  return isBootstrapAdminByHandle(handle, env);
}
