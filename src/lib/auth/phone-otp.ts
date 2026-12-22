import { consumeLocalOtp, issueLocalOtp } from "@/lib/auth/local-otp";
import { emptyVisionProfile, type VerifiedPhone, type VerifyFailure } from "@/lib/auth/whatsapp-identity";
import {
  localOtpAllowed,
  parseVisionProfile,
  visionFetchMe,
  visionOtpEnabled,
  visionSendOtp,
  visionVerificationAccepted,
  visionVerifyOtp,
} from "@/lib/auth/tatva-vision";

export async function sendPhoneOtp(digits: string, clientIp?: string) {
  if (!visionOtpEnabled()) {
    if (!localOtpAllowed()) {
      return {
        ok: false as const,
        error: "WhatsApp codes are not available right now. Try again in a few minutes.",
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

  const result = await visionSendOtp(digits, clientIp);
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
  clientIp?: string,
): Promise<VerifiedPhone | VerifyFailure> {
  if (!visionOtpEnabled()) {
    if (!localOtpAllowed()) {
      return { ok: false, error: "WhatsApp codes are not available right now. Try again in a few minutes.", status: 502 };
    }
    const local = await consumeLocalOtp(digits, otp);
    if (!local.ok) return { ok: false, error: local.error, status: 401 };
    return { ok: true, provider: "local", digits, profile: emptyVisionProfile() };
  }

  const result = await visionVerifyOtp(digits, otp, clientIp);
  if (!visionVerificationAccepted(result.status, result.json)) {
    return {
      ok: false,
      error: "This WhatsApp code was already used or expired. Tap Resend and enter the latest 6 digits.",
      status: 401,
    };
  }

  let profile = parseVisionProfile(result.json, result.headers);
  if (profile.token && !profile.userId) {
    const extra = await visionFetchMe(profile.token, clientIp);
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
