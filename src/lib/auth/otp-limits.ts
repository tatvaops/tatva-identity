import { rateLimit } from "@/lib/auth/rate-limit";

const TEN_MIN_MS = 10 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const FIFTEEN_MIN_MS = 15 * 60 * 1000;

export type OtpLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

function failed(retryAfterSec: number): OtpLimitResult {
  return { ok: false, retryAfterSeconds: Math.max(1, retryAfterSec) };
}

/** Send: 3 / 10 min per phone, 10 / day per phone, 20 / hour per IP. */
export async function enforceOtpSendLimits(digits: string, ip: string): Promise<OtpLimitResult> {
  const phoneBurst = await rateLimit({ key: `otp:send:phone:10m:${digits}`, max: 3, windowMs: TEN_MIN_MS });
  const phoneDay = await rateLimit({ key: `otp:send:phone:day:${digits}`, max: 10, windowMs: DAY_MS });
  const ipHour = await rateLimit({ key: `otp:send:ip:hour:${ip}`, max: 20, windowMs: HOUR_MS });
  const blocked = [phoneBurst, phoneDay, ipHour].filter((row) => !row.ok);
  if (blocked.length === 0) return { ok: true };
  return failed(Math.max(...blocked.map((row) => row.retryAfterSec)));
}

/** Verify: 10 / 15 min per phone and per IP. */
export async function enforceOtpVerifyLimits(digits: string, ip: string): Promise<OtpLimitResult> {
  const phone = await rateLimit({ key: `otp:verify:phone:${digits}`, max: 10, windowMs: FIFTEEN_MIN_MS });
  const byIp = await rateLimit({ key: `otp:verify:ip:${ip}`, max: 10, windowMs: FIFTEEN_MIN_MS });
  const blocked = [phone, byIp].filter((row) => !row.ok);
  if (blocked.length === 0) return { ok: true };
  return failed(Math.max(...blocked.map((row) => row.retryAfterSec)));
}
