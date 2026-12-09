const DEFAULT_BASE = "https://devopsapi.withtatva.ai";
const TIMEOUT_MS = 8000;

export type VisionProfile = {
  token: string | null;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  phone: string | null;
};

function baseUrl() {
  return (process.env.TATVA_USERS_API_BASE_URL?.trim() || DEFAULT_BASE).replace(/\/$/, "");
}

export function visionOtpEnabled() {
  return process.env.TATVA_VISION_OTP_ENABLED !== "false";
}

/** Booleans and public base URL only — never secret values. For operator Settings. */
export function visionEnvStatus() {
  const base = baseUrl();
  const customBase = Boolean(process.env.TATVA_USERS_API_BASE_URL?.trim());
  return {
    enabled: visionOtpEnabled(),
    baseUrl: base,
    customBase,
    sendPath: VISION_SEND_OTP_PATH,
    verifyPath: VISION_VERIFY_OTP_PATH,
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

/** Live Users API routes. The /vision/* paths now 404 on devopsapi.withtatva.ai. */
export const VISION_SEND_OTP_PATH = "/users/api/auth/send-otp";
export const VISION_VERIFY_OTP_PATH = "/users/api/auth/verify-otp";
export const VISION_PROFILE_PATHS = ["/users/api/users/me", "/users/api/auth/me", "/users/api/user/me"] as const;

export async function visionSendOtp(digits: string) {
  return postJson(VISION_SEND_OTP_PATH, { phoneNumber: digits });
}

export async function visionVerifyOtp(digits: string, otp: string) {
  return postJson(VISION_VERIFY_OTP_PATH, { phoneNumber: digits, otp });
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
      if (profile.displayName || profile.email || profile.avatarUrl) return profile;
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

