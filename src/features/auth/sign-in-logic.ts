/**
 * Pure helpers for the WhatsApp sign-in form: phone and code clean-up, and
 * mapping API status codes to dictionary error keys. No React or Next imports.
 */
import { normalizeIndianMobile } from "@/lib/auth/phone";
import type { SignInChannel, SignInPauseReason } from "@/lib/auth/whatsapp-switch";
import type { Dictionary } from "@/lib/i18n";

/**
 * A dictionary error, or the development-only refusal for a number that is not
 * in IDENTITI_LOCAL_OTP_PHONES (English only, like the rest of the on-screen
 * code copy; see LOCAL_CODE_ERRORS in sign-in-form.tsx).
 */
export type SignInErrorKey = keyof Dictionary["signIn"]["errors"] | "localPhoneNotListed";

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

/** Response code the OTP routes send with a 503 when mobile sign-in is switched off. */
export const SIGN_IN_PAUSED_CODE = "signin_paused";

/**
 * Response code the OTP routes send with a 503 when this deployment cannot start
 * sessions (sessionsConfigured() in lib/supabase/env.ts), before any code is sent.
 */
export const SIGN_IN_NOT_CONFIGURED_CODE = "SIGN_IN_NOT_CONFIGURED";

/** Why an OTP route refused while sign-in is paused, from its 503 and code; null for any other answer. */
export function responsePauseReason(status: number, code?: string | null): SignInPauseReason | null {
  if (status !== 503) return null;
  if (code === SIGN_IN_PAUSED_CODE) return "switched_off";
  if (code === SIGN_IN_NOT_CONFIGURED_CODE) return "not_configured";
  return null;
}

/**
 * The paused panel's title and body, or null while the form is offered. `pausedNow`
 * is a route's paused answer since the page loaded (responsePauseReason) and wins;
 * otherwise the server page's `channel` and `pauseReason` (signInPauseReason) decide.
 * A site that cannot start sessions gets its own title and body, whenever it is found;
 * a switch turned off after the page loaded says so with errors.paused.
 */
export function pausedPanel(input: {
  pausedNow: SignInPauseReason | null;
  channel: SignInChannel;
  pauseReason?: SignInPauseReason | null;
  copy: Pick<Dictionary["signIn"], "paused" | "notConfigured" | "errors">;
}): { title: string; body: string } | null {
  const { pausedNow, copy } = input;
  const pause = pausedNow ?? (input.channel === "off" ? (input.pauseReason ?? "switched_off") : null);
  if (!pause) return null;
  if (pause === "not_configured") return { title: copy.notConfigured.title, body: copy.notConfigured.body };
  return { title: copy.paused.title, body: pausedNow ? copy.errors.paused : copy.paused.body };
}

/**
 * Response code the OTP routes send with a 403 on a development server when the
 * number is not in IDENTITI_LOCAL_OTP_PHONES (localCodePhoneAllowed in
 * lib/auth/whatsapp-switch.ts).
 */
export const LOCAL_PHONE_NOT_LISTED_CODE = "local_phone_not_listed";

/** Error key for a failed POST /api/auth/whatsapp/send-otp. */
export function sendOtpErrorKey(status: number, code?: string | null): SignInErrorKey {
  if (status === 503 && code === SIGN_IN_PAUSED_CODE) return "paused";
  if (status === 403 && code === LOCAL_PHONE_NOT_LISTED_CODE) return "localPhoneNotListed";
  if (status === 400) return "invalidPhone";
  if (status === 429) return "tooManyCodes";
  return "providerUnavailable";
}

/** Error key for a failed POST /api/auth/whatsapp/verify-otp. */
export function verifyOtpErrorKey(status: number, code?: string | null): SignInErrorKey {
  if (status === 503 && code === SIGN_IN_PAUSED_CODE) return "paused";
  if (status === 403 && code === LOCAL_PHONE_NOT_LISTED_CODE) return "localPhoneNotListed";
  if (status === 400) return "invalidCode";
  if (status === 409) return "identityConflict";
  if (status === 401 || status === 403 || status === 410) return "wrongOrExpired";
  if (status === 429) return "tooManyAttempts";
  return "verifyFailed";
}

/**
 * Why the person was sent to sign in, from the page they asked for. Only the
 * private pages whose purpose is plain from the path; anything else gets no line.
 */
export type SignInReason = "notifications" | "applications" | "messages" | "saved";

const REASON_PATHS: ReadonlyArray<readonly [string, SignInReason]> = [
  ["/notifications", "notifications"],
  ["/applications", "applications"],
  ["/messages", "messages"],
  ["/saved", "saved"],
];

/** `next` is the already-validated in-site return path (safeNextPath). */
export function signInReason(next: string | null | undefined): SignInReason | null {
  const path = (next ?? "").split(/[?#]/)[0];
  for (const [prefix, reason] of REASON_PATHS) {
    if (path === prefix || path.startsWith(`${prefix}/`)) return reason;
  }
  return null;
}
