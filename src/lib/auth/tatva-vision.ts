import {
  TATVA_AUTH_ME_PATH,
  TATVA_PROFILE_PATHS,
  TATVA_REFRESH_PATH,
  TATVA_SEND_OTP_PATH,
  TATVA_USER_ME_PATH,
  TATVA_USERS_ME_PATH,
  TATVA_VERIFY_OTP_PATH,
} from "@/lib/tatva-ops/paths";
import { explainTatvaStack, resolveTatvaApiBaseUrl, tatvaIdentityIssuer } from "@/lib/tatva-ops/stack";

const TIMEOUT_MS = 15_000;
const SEND_RETRY_STATUSES = new Set([502, 503, 504]);
const SEND_RETRY_DELAYS_MS = [350, 700];

export type VisionProfile = {
  token: string | null;
  refreshToken: string | null;
  userId: string | null;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  phone: string | null;
};

type VisionCall = {
  ok: boolean;
  status: number;
  json: unknown;
  headers: Headers;
};

/** @deprecated Prefer resolveTatvaApiBaseUrl — kept for older imports/tests. */
export const DEFAULT_BASE = "https://devopsapi.withtatva.ai";

function baseUrl(env: Record<string, string | undefined> = process.env) {
  return resolveTatvaApiBaseUrl(env);
}

export function visionOtpEnabled() {
  return process.env.TATVA_VISION_OTP_ENABLED !== "false";
}

/**
 * Local fake OTP is only for a developer machine. A deployed environment
 * (production, or any Vercel runtime) never issues one.
 */
export function localOtpAllowed(env: Record<string, string | undefined> = process.env) {
  if (env.TATVA_VISION_OTP_ENABLED !== "false") return false;
  if (env.NODE_ENV === "production") return false;
  if ((env.VERCEL_ENV ?? "").trim()) return false;
  return true;
}

/** Booleans and public base URL only — never secret values. For operator Settings. */
export function visionEnvStatus(env: Record<string, string | undefined> = process.env) {
  const explained = explainTatvaStack(env);
  const base = baseUrl(env);
  const ignoredCustom = Boolean(env.TATVA_USERS_API_BASE_URL?.trim());
  return {
    enabled: visionOtpEnabled(),
    baseUrl: base,
    stack: explained.stack,
    stackReason: explained.reason,
    readyForProd: explained.readyForProd,
    issuer: tatvaIdentityIssuer(env),
    /** True when TATVA_USERS_API_BASE_URL is set; host still follows the stack. */
    customBaseIgnored: ignoredCustom,
    sendPath: VISION_SEND_OTP_PATH,
    verifyPath: VISION_VERIFY_OTP_PATH,
    refreshPath: VISION_REFRESH_PATH,
    mePath: VISION_PROFILE_PATHS[0],
  };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function requestHeaders(clientIp?: string): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const ip = clientIp?.trim();
  if (ip && ip !== "unknown") headers["X-Forwarded-For"] = ip;
  return headers;
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { message: text };
  }
}

async function postJson(path: string, body: unknown, clientIp?: string): Promise<VisionCall> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${baseUrl()}${path}`, {
      method: "POST",
      headers: requestHeaders(clientIp),
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });
    return {
      ok: response.ok,
      status: response.status,
      json: await readBody(response),
      headers: response.headers,
    };
  } finally {
    clearTimeout(timer);
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function pickString(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    const record = asRecord(value);
    const oid = record && typeof record.$oid === "string" ? record.$oid.trim() : "";
    if (oid) return oid;
  }
  return null;
}

function nestedUser(payload: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 4) return null;
  const obj = asRecord(payload);
  if (!obj) return null;
  const direct = asRecord(obj.user);
  if (direct && pickString(direct._id, direct.id)) return direct;
  const nested = nestedUser(obj.user, depth + 1) ?? nestedUser(obj.data, depth + 1);
  if (nested) return nested;
  return pickString(obj._id, obj.id) ? obj : null;
}

function headerToken(headers?: Headers | null) {
  if (!headers) return null;
  const authorization = headers.get("authorization")?.trim() ?? "";
  if (/^bearer\s+/i.test(authorization)) return authorization.replace(/^bearer\s+/i, "").trim() || null;
  return pickString(headers.get("x-access-token"));
}

export function parseVisionProfile(payload: unknown, headers?: Headers | null): VisionProfile {
  const root = asRecord(payload) ?? {};
  const data = asRecord(root.data) ?? root;
  const user = nestedUser(payload) ?? asRecord(data.user) ?? asRecord(root.user) ?? asRecord(data) ?? {};
  return {
    token: pickString(
      root.token,
      root.accessToken,
      root.access_token,
      root.jwt,
      data.token,
      data.accessToken,
      data.access_token,
      data.jwt,
      user.token,
      user.accessToken,
      user.access_token,
      user.jwt,
      headerToken(headers),
    ),
    refreshToken: pickString(
      root.refreshToken,
      root.refresh_token,
      data.refreshToken,
      data.refresh_token,
      user.refreshToken,
      user.refresh_token,
    ),
    userId: pickString(user._id, user.id, data._id, root._id, data.userId, data.user_id),
    email: pickString(user.email, data.email, root.email),
    displayName: pickString(user.fullName, user.name, user.displayName, data.fullName, data.name, root.fullName),
    avatarUrl: pickString(user.profilePicture, user.avatarUrl, user.image, data.profilePicture, root.profilePicture),
    phone: pickString(user.phone, user.phoneNumber, data.phone, root.phone),
  };
}

/**
 * The TatvaOps user an answer names explicitly: a `user` record's _id or id,
 * or a userId / user_id field, at the nestings parseVisionProfile accepts.
 * Unlike parseVisionProfile's userId, a bare _id on the answer itself does not
 * count: a refresh answer's own _id may be its token record's, not a user's.
 */
export function visionExplicitUserId(payload: unknown, depth = 0): string | null {
  if (depth > 4) return null;
  const obj = asRecord(payload);
  if (!obj) return null;
  const user = asRecord(obj.user);
  const named = (user ? pickString(user._id, user.id) : null) ?? pickString(obj.userId, obj.user_id);
  if (named) return named;
  return visionExplicitUserId(obj.user, depth + 1) ?? visionExplicitUserId(obj.data, depth + 1);
}

/**
 * Did TatvaOps confirm the call? A 2xx status is required, and a body that
 * explicitly reports failure is treated as a rejection even when the status is 2xx.
 */
export function visionVerificationAccepted(status: number, payload: unknown): boolean {
  if (status < 200 || status >= 300) return false;
  const root = asRecord(payload);
  if (!root) return true;
  if (root.success === false) return false;
  const data = asRecord(root.data) ?? {};
  for (const source of [root, data]) {
    for (const flag of ["success", "verified", "valid", "ok"]) {
      if (source[flag] === false || source[flag] === "false") return false;
    }
    const state = typeof source.status === "string" ? source.status.toLowerCase() : "";
    if (["error", "fail", "failed", "failure", "invalid", "expired"].includes(state)) return false;
    if (source.error !== undefined && source.error !== null && source.error !== false && source.error !== "") return false;
  }
  return true;
}

export function accessTokenExpiresAt(token: string): number | null {
  const payload = token.split(".")[1];
  if (!payload) return null;
  try {
    const json = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { exp?: unknown };
    return typeof json.exp === "number" && Number.isFinite(json.exp) ? json.exp : null;
  } catch {
    return null;
  }
}

/** Refresh about 30 seconds before the access token expires. */
export function accessTokenNeedsRefresh(token: string, nowMs = Date.now()): boolean {
  const exp = accessTokenExpiresAt(token);
  if (exp == null) return true;
  return exp * 1000 - nowMs <= 30_000;
}

/** Live Users API routes. The /vision/* paths now 404 on TatvaOps. */
export const VISION_SEND_OTP_PATH = TATVA_SEND_OTP_PATH;
export const VISION_VERIFY_OTP_PATH = TATVA_VERIFY_OTP_PATH;
export const VISION_REFRESH_PATH = TATVA_REFRESH_PATH;
export const VISION_PROFILE_PATHS = TATVA_PROFILE_PATHS;
/** @deprecated Use VISION_PROFILE_PATHS[0] (/users/api/auth/me). */
export const VISION_LEGACY_ME_PATHS = [TATVA_USERS_ME_PATH, TATVA_AUTH_ME_PATH, TATVA_USER_ME_PATH] as const;

export async function visionSendOtp(digits: string, clientIp?: string) {
  const body = { phoneNumber: digits, countryCode: "+91" };
  let last: VisionCall | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    last = await postJson(VISION_SEND_OTP_PATH, body, clientIp);
    if (!SEND_RETRY_STATUSES.has(last.status) || attempt === 2) return last;
    await sleep(SEND_RETRY_DELAYS_MS[attempt] ?? 700);
  }
  return last ?? { ok: false, status: 502, json: null, headers: new Headers() };
}

export async function visionVerifyOtp(digits: string, otp: string, clientIp?: string) {
  return postJson(VISION_VERIFY_OTP_PATH, { phoneNumber: digits, otp }, clientIp);
}

/** POST /users/api/auth/refresh — keeps the OTP access token usable for projects. */
export async function visionRefreshToken(refreshToken: string) {
  const token = refreshToken.trim();
  if (token.length < 20) return { ok: false, status: 400, json: null as unknown, headers: new Headers() };
  for (const body of [{ refreshToken: token }, { refresh_token: token }]) {
    const result = await postJson(VISION_REFRESH_PATH, body);
    if (!result.ok || !visionVerificationAccepted(result.status, result.json)) {
      const message =
        typeof asRecord(result.json)?.message === "string" ? String(asRecord(result.json)?.message) : "";
      if (/refresh token is required/i.test(message)) continue;
      return result;
    }
    return result;
  }
  return { ok: false, status: 400, json: null as unknown, headers: new Headers() };
}

export async function visionFetchMe(token: string, clientIp?: string) {
  const paths = VISION_PROFILE_PATHS;
  for (const path of paths) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(`${baseUrl()}${path}`, {
        headers: {
          ...requestHeaders(clientIp),
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
        cache: "no-store",
      });
      const json = await readBody(response);
      if (!visionVerificationAccepted(response.status, json)) continue;
      const profile = parseVisionProfile(json, response.headers);
      if (profile.userId || profile.displayName || profile.email || profile.avatarUrl) return profile;
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}
