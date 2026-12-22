/**
 * Pure helpers for the WhatsApp sign-in form: phone and code clean-up, and
 * mapping API status codes to dictionary error keys. No React or Next imports.
 */
import { normalizeIndianMobile } from "@/lib/auth/phone";
import type { Dictionary } from "@/lib/i18n";

export type SignInErrorKey = keyof Dictionary["signIn"]["errors"];

/** Seconds before a new code can be requested after one is sent. */
export const RESEND_COOLDOWN_SECONDS = 30;

const MOBILE = /^[6-9]\d{9}$/;
const PREFIXES = ["0091", "91", "0"] as const;

/**
 * Clean what the person typed or pasted into the mobile number field without
 * truncating it: keep digits only, then drop a leading 0091 / 91 / 0 when what
 * remains is exactly a valid 10-digit Indian mobile. Partial input is returned
 * as digits so typing is never blocked.
 *
 *   "+91 98765 43210" -> "9876543210"
 *   "098765-43210"    -> "9876543210"
 *   "98765"           -> "98765"
 */
export function normalisePhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (MOBILE.test(digits)) return digits;
  for (const prefix of PREFIXES) {
    if (digits.startsWith(prefix)) {
      const rest = digits.slice(prefix.length);
      if (MOBILE.test(rest)) return rest;
    }
  }
  return digits;
}

/** The 10-digit mobile to send to the API, or null when the input is not a valid Indian mobile. */
export function toIndianMobile(raw: string): string | null {
  return normalizeIndianMobile(normalisePhoneInput(raw));
}

/** "9876543210" -> "+91 98765 43210" for display. */
export function formatIndianMobile(digits: string): string {
  return digits.length === 10 ? `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` : `+91 ${digits}`;
}

/**
 * Pull a 6-digit code out of whatever was typed or pasted ("123 456",
 * "Your IDENTITI code is 123456"). Falls back to the first six digits.
 */
export function extractOtp(raw: string): string {
  const match = /(\d{6})/.exec(raw.replace(/\s/g, ""));
  return match?.[1] ?? raw.replace(/\D/g, "").slice(0, 6);
}

/** Error key for a failed POST /api/auth/whatsapp/send-otp. */
export function sendOtpErrorKey(status: number): SignInErrorKey {
  if (status === 400) return "invalidPhone";
  if (status === 429) return "tooManyCodes";
  return "providerUnavailable";
}

/** Error key for a failed POST /api/auth/whatsapp/verify-otp. */
export function verifyOtpErrorKey(status: number): SignInErrorKey {
  if (status === 400) return "invalidCode";
  if (status === 409) return "identityConflict";
  if (status === 401 || status === 403 || status === 410) return "wrongOrExpired";
  if (status === 429) return "tooManyAttempts";
  return "verifyFailed";
}
