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

const TIMEOUT_MS = 8000;

export type VisionProfile = {
  token: string | null;
  refreshToken: string | null;
  userId: string | null;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  phone: string | null;
};

/** @deprecated Prefer resolveTatvaApiBaseUrl — kept for older imports/tests. */
export const DEFAULT_BASE = "https://devopsapi.withtatva.ai";

function baseUrl(env: Record<string, string | undefined> = process.env) {
  return resolveTatvaApiBaseUrl(env);
}

export function visionOtpEnabled() {
  return process.env.TATVA_VISION_OTP_ENABLED !== "false";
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

async function postJson(path: string, body: unknown) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${baseUrl()}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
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

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function pickString(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

export function parseVisionProfile(payload: unknown): VisionProfile {
  const root = asRecord(payload) ?? {};
  const data = asRecord(root.data) ?? root;
  const user = asRecord(data.user) ?? asRecord(root.user) ?? {};
  return {
    token: pickString(data.token, data.accessToken, data.access_token, root.token, root.accessToken),
    refreshToken: pickString(
      data.refreshToken,
      data.refresh_token,
      root.refreshToken,
      root.refresh_token,
    ),
    userId: pickString(user._id, user.id, data.userId, data.user_id, data._id, root._id),
    email: pickString(user.email, data.email),
    displayName: pickString(user.fullName, user.name, user.displayName, data.fullName, data.name),
    avatarUrl: pickString(user.profilePicture, user.avatarUrl, user.image, data.profilePicture),
    phone: pickString(user.phone, user.phoneNumber, data.phone),
  };
}

/**
 * Did Tatva Vision confirm the code? A 2xx status is required, and a body that
 * explicitly reports failure (success / verified / valid false, an error status,
 * or an error field) is treated as a rejection even when the status is 2xx.
 */
export function visionVerificationAccepted(status: number, payload: unknown): boolean {
  if (status < 200 || status >= 300) return false;
  const root = asRecord(payload);
  if (!root) return true;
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

/** Live Users API routes. The /vision/* paths now 404 on TatvaOps. */
export const VISION_SEND_OTP_PATH = TATVA_SEND_OTP_PATH;
export const VISION_VERIFY_OTP_PATH = TATVA_VERIFY_OTP_PATH;
export const VISION_REFRESH_PATH = TATVA_REFRESH_PATH;
export const VISION_PROFILE_PATHS = TATVA_PROFILE_PATHS;
/** @deprecated Use VISION_PROFILE_PATHS[0] (/users/api/auth/me). */
export const VISION_LEGACY_ME_PATHS = [TATVA_USERS_ME_PATH, TATVA_AUTH_ME_PATH, TATVA_USER_ME_PATH] as const;

export async function visionSendOtp(digits: string) {
  return postJson(VISION_SEND_OTP_PATH, { phoneNumber: digits });
}

export async function visionVerifyOtp(digits: string, otp: string) {
  return postJson(VISION_VERIFY_OTP_PATH, { phoneNumber: digits, otp });
}

/** POST /users/api/auth/refresh — keeps the OTP access token usable for projects. */
export async function visionRefreshToken(refreshToken: string) {
  const token = refreshToken.trim();
  if (token.length < 20) return { ok: false, status: 400, json: null as unknown };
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
  return { ok: false, status: 400, json: null as unknown };
}

export async function visionFetchMe(token: string) {
  const paths = VISION_PROFILE_PATHS;
  for (const path of paths) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(`${baseUrl()}${path}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok) continue;
      const json: unknown = await response.json().catch(() => null);
      const profile = parseVisionProfile(json);
      if (profile.displayName || profile.email || profile.avatarUrl || profile.userId) return profile;
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}
