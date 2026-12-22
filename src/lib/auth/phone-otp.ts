import { consumeLocalOtp, issueLocalOtp } from "@/lib/auth/local-otp";
import { emptyVisionProfile, type VerifiedPhone, type VerifyFailure } from "@/lib/auth/whatsapp-identity";
import {
  parseVisionProfile,
  visionFetchMe,
  visionOtpEnabled,
  visionSendOtp,
  visionVerificationAccepted,
  visionVerifyOtp,
} from "@/lib/auth/tatva-vision";

/** Where a sign-in code comes from: TatvaOps (on WhatsApp) or this site's own on-screen codes. */
export type PhoneOtpProvider = "tatva-otp" | "local";

export type PhoneOtpOptions = {
  /** From the sign-in channel (lib/auth/whatsapp-switch.ts). Unset: TatvaOps unless Tatva Vision is switched off. */
  provider?: PhoneOtpProvider;
  /** The visitor's address, passed on to TatvaOps. */
  clientIp?: string;
};

/** Same words as the form's on-screen-code copy: this refusal only ever answers a request for on-screen codes. */
const CODES_UNAVAILABLE = "Sign-in codes are not available right now. Try again in a few minutes.";

function defaultProvider(): PhoneOtpProvider {
  return visionOtpEnabled() ? "tatva-otp" : "local";
}

/**
 * The site's own codes only ever come from a developer's machine: a deployed
 * environment (production, or any Vercel runtime) never issues one, whichever
 * channel asked. Same rule as localOtpAllowed in lib/auth/tatva-vision.ts,
 * without its Tatva Vision condition, because the sign-in channel also offers
 * on-screen codes while Tatva Vision is configured but WhatsApp sign-in is paused.
 */
function localCodesAllowedHere(env: Record<string, string | undefined> = process.env) {
  if (env.NODE_ENV === "production") return false;
  if ((env.VERCEL_ENV ?? "").trim()) return false;
  return true;
}

export async function sendPhoneOtp(digits: string, options: PhoneOtpOptions = {}) {
  const provider = options.provider ?? defaultProvider();
  if (provider === "local") {
    if (!localCodesAllowedHere()) {
      return {
        ok: false as const,
        error: CODES_UNAVAILABLE,
        status: 502 as const,
      };
    }
    const otp = await issueLocalOtp(digits);
    const showDev = process.env.NODE_ENV !== "production";
    return {
      ok: true as const,
      provider: "local" as const,
      devOtp: showDev ? otp : undefined,
    };
  }

  const result = await visionSendOtp(digits, options.clientIp);
  if (!result.ok || !visionVerificationAccepted(result.status, result.json)) {
    return {
      ok: false as const,
      error: "Could not send the WhatsApp code. Try again in a moment.",
      status: 502 as const,
    };
  }
  return { ok: true as const, provider: "tatva-otp" as const };
}

export async function verifyPhoneOtp(
  digits: string,
  otp: string,
  options: PhoneOtpOptions = {},
): Promise<VerifiedPhone | VerifyFailure> {
  const provider = options.provider ?? defaultProvider();
  if (provider === "local") {
    if (!localCodesAllowedHere()) {
      return { ok: false, error: CODES_UNAVAILABLE, status: 502 };
    }
    const local = await consumeLocalOtp(digits, otp);
    if (!local.ok) return { ok: false, error: local.error, status: 401 };
    return { ok: true, provider: "local", digits, profile: emptyVisionProfile() };
  }

  const result = await visionVerifyOtp(digits, otp, options.clientIp);
  if (!visionVerificationAccepted(result.status, result.json)) {
    return {
      ok: false,
      error: "This WhatsApp code was already used or expired. Tap Resend and enter the latest 6 digits.",
      status: 401,
    };
  }

  let profile = parseVisionProfile(result.json, result.headers);
  if (profile.token && !profile.userId) {
    const extra = await visionFetchMe(profile.token, options.clientIp);
    if (extra) {
      profile = {
        ...profile,
        ...extra,
        token: profile.token,
        refreshToken: profile.refreshToken ?? extra.refreshToken,
        userId: profile.userId ?? extra.userId,
      };
    }
  }

  if (!profile.userId) {
    return {
      ok: false,
      error: "TatvaOps did not return a user id for this number.",
      status: 401,
      code: "pm_identity_required",
    };
  }

  return { ok: true, provider: "tatva-otp", digits, profile };
}
