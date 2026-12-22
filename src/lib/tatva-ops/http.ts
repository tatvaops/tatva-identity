import { resolveTatvaApiBaseUrl } from "@/lib/tatva-ops/stack";

export const TATVA_OPS_TIMEOUT_MS = 15_000;

type Env = Record<string, string | undefined>;

/*
 * TatvaOps takes separate credentials, and none ever stands in for another:
 * - a signed-in person's access token, as Bearer: their own profile, projects and address, their vendor image
 *   uploads and disputes, and their own vendor address after the vendor-service key;
 * - the service token, as Bearer: the vendor list, vendor detail and the service catalog;
 * - API keys, as x-api-key and never as Bearer: the vendor-service key (vendor address, vendor image delete) and the
 *   users key (the signed-in person's own address).
 * An access token only goes to the stack that issued it: callers check it with assertSameStackToken.
 */

export function tatvaBearerHeaders(accessToken: string): Record<string, string> {
  return {
    Accept: "application/json",
    Authorization: `Bearer ${accessToken.trim()}`,
  };
}

/**
 * The service token for the vendor list, vendor detail and the service catalog, read from TATVA_SERVICE_TOKEN only.
 * Generic names such as SERVICE_TOKEN could belong to another service.
 */
export function tatvaServiceToken(env: Env = process.env): string {
  return (env.TATVA_SERVICE_TOKEN || "").trim();
}

/**
 * The service token as Bearer. Without it the call carries no credential at all, never an API key in its place:
 * vendor detail stays closed, and the vendor list and service catalog still try this stack.
 */
export function tatvaServiceTokenHeaders(env: Env = process.env): Record<string, string> {
  const token = tatvaServiceToken(env);
  return token ? tatvaBearerHeaders(token) : { Accept: "application/json" };
}

/**
 * Vendor-service key, sent only as `x-api-key`: vendor address and image delete refuse it, and the service token,
 * as Bearer. No fallback to any other credential.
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
