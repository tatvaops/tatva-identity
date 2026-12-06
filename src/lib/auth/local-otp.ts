import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { kvDel, kvGet, kvIncr, kvSet } from "@/lib/auth/kv";

const OTP_TTL_MS = 5 * 60 * 1000;
export const LOCAL_OTP_MAX_ATTEMPTS = 3;

const WRONG_OR_EXPIRED = "That code is wrong or expired. Request a new one.";
const TOO_MANY = "Too many wrong codes. Request a new one.";
const DEV_SECRET = "tatva-local-otp-dev-only";

/**
 * Local OTP codes are HMAC'd with a dedicated secret. Production must set
 * OTP_HMAC_SECRET: reusing another credential (such as the service-role key)
 * as an HMAC key couples two secrets that should rotate independently.
 */
export function localOtpSecret(env: Record<string, string | undefined> = process.env): string {
  const secret = env.OTP_HMAC_SECRET?.trim();
  if (secret) return secret;
  if (env.NODE_ENV === "production") {
    throw new Error("OTP_HMAC_SECRET is required when local OTP is enabled.");
  }
  return DEV_SECRET;
}

function otpHash(digits: string, otp: string) {
  return createHmac("sha256", localOtpSecret()).update(`${digits}:${otp}`).digest("hex");
}

function hashesEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function codeKey(digits: string) {
  return `otp:local:${digits}`;
}

function triesKey(digits: string) {
  return `otp:local:tries:${digits}`;
}

/** The development code may be shown in the UI only off-production and on a loopback host. */
export function mayRevealDevOtp(host: string | null | undefined, nodeEnv: string | undefined = process.env.NODE_ENV) {
  if (nodeEnv === "production" || !host) return false;
  const hostname = host.trim().toLowerCase().replace(/:\d+$/, "");
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

export async function issueLocalOtp(digits: string) {
  const otp = String(randomInt(100000, 1000000));
  const hash = otpHash(digits, otp);
  await kvDel(triesKey(digits));
  await kvSet(codeKey(digits), hash, OTP_TTL_MS);
  return otp;
}

export type LocalOtpResult = { ok: true } | { ok: false; error: string };

export async function consumeLocalOtp(digits: string, otp: string): Promise<LocalOtpResult> {
  // Count the attempt before reading or comparing anything, so parallel guesses
  // all spend the budget even if they race each other.
  const tries = await kvIncr(triesKey(digits), OTP_TTL_MS);
  if (tries > LOCAL_OTP_MAX_ATTEMPTS) {
    await kvDel(codeKey(digits));
    return { ok: false, error: TOO_MANY };
  }

  const stored = await kvGet(codeKey(digits));
  if (!stored) return { ok: false, error: WRONG_OR_EXPIRED };

  if (!hashesEqual(stored, otpHash(digits, otp))) {
    return { ok: false, error: WRONG_OR_EXPIRED };
  }

  // Only the request that actually deletes the code wins; a parallel request
  // presenting the same correct code finds it already consumed.
  const consumed = await kvDel(codeKey(digits));
  if (!consumed) return { ok: false, error: WRONG_OR_EXPIRED };
  await kvDel(triesKey(digits));
  return { ok: true };
}
