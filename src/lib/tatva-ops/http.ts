import { resolveTatvaApiBaseUrl } from "@/lib/tatva-ops/stack";

export const TATVA_OPS_TIMEOUT_MS = 12_000;

type Env = Record<string, string | undefined>;

/*
 * TatvaOps takes three different credentials, and none ever stands in for another:
 * - a signed-in person's access token, as Bearer: their own profile, projects and address;
 * - the service token, as Bearer: the vendor list and vendor detail;
 * - API keys, as x-api-key and never as Bearer: the vendor-service key (vendor address) and the
 *   users key (the signed-in person's own address).
 */

export function tatvaBearerHeaders(accessToken: string): Record<string, string> {
  return {
    Accept: "application/json",
    Authorization: `Bearer ${accessToken.trim()}`,
  };
}

/**
 * The service token, read from TATVA_SERVICE_TOKEN only. Generic names such as SERVICE_TOKEN could belong to
 * another service, and the API keys are never sent as Bearer.
 */
export function tatvaServiceToken(env: Env = process.env): string {
  return (env.TATVA_SERVICE_TOKEN ?? "").trim();
}

/** The service token as Bearer, for the vendor list and vendor detail. Null when it is not set. */
export function tatvaServiceHeaders(env: Env = process.env): Record<string, string> | null {
  const token = tatvaServiceToken(env);
  return token ? tatvaBearerHeaders(token) : null;
}

/** Vendor-service key, sent only as `x-api-key` (vendor address). No fallback to any other credential. */
export function tatvaVendorApiKey(env: Env = process.env): string {
  return (env.TATVA_VENDOR_API_KEY ?? "").trim();
}

export function tatvaApiKeyHeaders(env: Env = process.env): Record<string, string> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const key = tatvaVendorApiKey(env);
  if (key) headers["x-api-key"] = key;
  return headers;
}

/** Users-service key only — no vendor-key fallback. */
export function tatvaUsersApiKey(env: Env = process.env): string {
  return (env.TATVA_PM_USERS_API_KEY || "").trim();
}

export function tatvaUsersApiKeyHeaders(env: Env = process.env): Record<string, string> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const key = tatvaUsersApiKey(env);
  if (key) headers["x-api-key"] = key;
  return headers;
}

export type TatvaFetchResult = {
  ok: boolean;
  status: number;
  json: unknown;
};

export async function tatvaFetch(
  path: string,
  options: {
    method?: "GET" | "POST";
    headers?: Record<string, string>;
    body?: unknown;
    timeoutMs?: number;
    env?: Env;
  } = {},
): Promise<TatvaFetchResult> {
  const base = resolveTatvaApiBaseUrl(options.env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? TATVA_OPS_TIMEOUT_MS);
  try {
    const response = await fetch(`${base}${path}`, {
      method: options.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
      cache: "no-store",
    });
    const text = await response.text();
    let json: unknown = null;
    if (text) {
      try {
        json = JSON.parse(text) as unknown;
      } catch {
        json = { message: text };
      }
    }
    return { ok: response.ok, status: response.status, json };
  } finally {
    clearTimeout(timer);
  }
}
