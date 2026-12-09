import { resolveTatvaApiBaseUrl } from "@/lib/tatva-ops/stack";

export const TATVA_OPS_TIMEOUT_MS = 12_000;

type Env = Record<string, string | undefined>;

export function tatvaBearerHeaders(accessToken: string): Record<string, string> {
  return {
    Accept: "application/json",
    Authorization: `Bearer ${accessToken.trim()}`,
  };
}

/**
 * Vendor-service key as `x-api-key` (vendor address refuses Bearer for this key).
 * Prefer TATVA_VENDOR_API_KEY; fall back to TATVA_SERVICE_TOKEN.
 */
export function tatvaVendorApiKey(env: Env = process.env): string {
  return (env.TATVA_VENDOR_API_KEY || env.TATVA_SERVICE_TOKEN || "").trim();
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
