import { resolveTatvaApiBaseUrl } from "@/lib/tatva-ops/stack";

export const TATVA_OPS_TIMEOUT_MS = 15_000;

type Env = Record<string, string | undefined>;

export function tatvaBearerHeaders(accessToken: string): Record<string, string> {
  return {
    Accept: "application/json",
    Authorization: `Bearer ${accessToken.trim()}`,
  };
}

/** Service token for vendor list, vendor detail, and the service catalog. */
export function tatvaServiceToken(env: Env = process.env): string {
  return (env.TATVA_SERVICE_TOKEN || "").trim();
}

export function tatvaServiceTokenHeaders(env: Env = process.env): Record<string, string> {
  const token = tatvaServiceToken(env);
  return token ? tatvaBearerHeaders(token) : { Accept: "application/json" };
}

/**
 * Vendor-service key as `x-api-key`. Vendor address and image delete refuse
 * this value (and the service token) when sent as Bearer.
 */
export function tatvaVendorApiKey(env: Env = process.env): string {
  return (env.TATVA_VENDOR_API_KEY || "").trim();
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

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** 2xx and a body that does not explicitly report failure. */
export function tatvaCallAccepted(status: number, payload: unknown): boolean {
  if (status < 200 || status >= 300) return false;
  const root = asRecord(payload);
  if (root && root.success === false) return false;
  return true;
}

export async function tatvaFetch(
  path: string,
  options: {
    method?: "GET" | "POST" | "DELETE" | "PATCH";
    headers?: Record<string, string>;
    body?: unknown;
    formData?: FormData;
    timeoutMs?: number;
    env?: Env;
  } = {},
): Promise<TatvaFetchResult> {
  const base = resolveTatvaApiBaseUrl(options.env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? TATVA_OPS_TIMEOUT_MS);
  try {
    const isForm = Boolean(options.formData);
    const response = await fetch(`${base}${path}`, {
      method: options.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(options.body !== undefined && !isForm ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
      body: isForm ? options.formData : options.body === undefined ? undefined : JSON.stringify(options.body),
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
    return { ok: tatvaCallAccepted(response.status, json), status: response.status, json };
  } finally {
    clearTimeout(timer);
  }
}
