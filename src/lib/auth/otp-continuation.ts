import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { kvDel, kvGet, kvSet } from "@/lib/auth/kv";
import { decryptTatvaSecret, encryptTatvaSecret } from "@/lib/auth/tatva-token-crypto";
import type { VisionProfile } from "@/lib/auth/tatva-vision";
import { errorFields, logEvent } from "@/lib/observability/log";
import { tatvaIdentityIssuer } from "@/lib/tatva-ops/stack";

export const OTP_ACCEPTED_COOKIE = "tatva_otp_accepted";
const ACCEPTED_TTL_MS = 5 * 60 * 1000;
/** How long the browser that had a code accepted may retry it after a session that did not start. */
const CACHE_TTL_MS = 2 * 60 * 1000;

type AcceptedRecord = {
  codeHash: string;
  profile: VisionProfile;
};

/**
 * Keys the accepted-code proof. Production has no fallback: without OTP_HMAC_SECRET it signs
 * no accepted cookie and remembers no login, and every code is checked with TatvaOps.
 */
function proofSecret(env: Record<string, string | undefined> = process.env) {
  const secret = env.OTP_HMAC_SECRET?.trim();
  if (secret) return secret;
  if (env.NODE_ENV === "production") return null;
  return "tatva-otp-proof-dev-only";
}

function hashesEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function codeHash(digits: string, code: string, secret: string) {
  return createHmac("sha256", secret).update(`${digits}:${code}`).digest("hex");
}

/** Keys name the TatvaOps stack, so a login remembered on Dev is never recalled on production, even if both share one store. */
function acceptedKey(digits: string) {
  return `otp:accepted:${tatvaIdentityIssuer()}:${digits}`;
}

function continuationKey(token: string) {
  return `otp:cont:${tatvaIdentityIssuer()}:${token}`;
}

async function seal(value: unknown) {
  return encryptTatvaSecret(JSON.stringify(value));
}

async function unseal<T>(payload: string | null): Promise<T | null> {
  if (!payload) return null;
  const plain = decryptTatvaSecret(payload);
  if (!plain) return null;
  try {
    return JSON.parse(plain) as T;
  } catch {
    return null;
  }
}

export function signAcceptedCode(digits: string, code: string, nowMs = Date.now()): string | null {
  const secret = proofSecret();
  if (!secret) return null;
  const exp = nowMs + ACCEPTED_TTL_MS;
  const mac = createHmac("sha256", secret).update(`${digits}:${code}:${exp}`).digest("hex");
  return `${exp}.${mac}`;
}

export function acceptedCodeMatches(cookie: string | undefined, digits: string, code: string, nowMs = Date.now()) {
  const secret = proofSecret();
  if (!secret || !cookie) return false;
  const [expRaw, mac] = cookie.split(".");
  const exp = Number(expRaw);
  if (!mac || !Number.isFinite(exp) || exp < nowMs) return false;
  const expected = createHmac("sha256", secret).update(`${digits}:${code}:${exp}`).digest("hex");
  return hashesEqual(mac, expected);
}

/** Remembers a login TatvaOps just accepted, for a short retry from the same browser. Off without a proof secret. */
export async function rememberAcceptedLogin(digits: string, code: string, profile: VisionProfile) {
  const secret = proofSecret();
  if (!secret) return;
  const sealed = await seal({ codeHash: codeHash(digits, code, secret), profile } satisfies AcceptedRecord);
  if (!sealed) return;
  await kvSet(acceptedKey(digits), sealed, CACHE_TTL_MS);
}

/**
 * The remembered login, only for the browser that had this code accepted: it must send the
 * signed accepted cookie for this phone and code. Anyone else who knows the code gets null,
 * so the code goes to TatvaOps, which refuses a used one.
 */
export async function recallAcceptedLogin(
  digits: string,
  code: string,
  acceptedCookie: string | undefined,
): Promise<VisionProfile | null> {
  const secret = proofSecret();
  if (!secret || !acceptedCodeMatches(acceptedCookie, digits, code)) return null;
  const record = await unseal<AcceptedRecord>(await kvGet(acceptedKey(digits)));
  if (!record?.profile || !record.codeHash) return null;
  if (!hashesEqual(record.codeHash, codeHash(digits, code, secret))) return null;
  return record.profile;
}

/** Removes the login remembered for this phone. True only for the caller that removed it (atomic on Redis). */
function forgetAcceptedLogin(digits: string) {
  return kvDel(acceptedKey(digits));
}

/**
 * The remembered login (see recallAcceptedLogin), taken out of the store so it starts one session
 * at most: of retries sent together only the one that removes it gets it, and the rest go to
 * TatvaOps, which refuses a used code. startSessionOnce puts it back if no session starts.
 */
export async function claimAcceptedLogin(
  digits: string,
  code: string,
  acceptedCookie: string | undefined,
): Promise<VisionProfile | null> {
  const profile = await recallAcceptedLogin(digits, code, acceptedCookie);
  if (!profile || !(await forgetAcceptedLogin(digits))) return null;
  return profile;
}

/**
 * Runs `start`, the session step for a phone TatvaOps verified, then settles the login remembered
 * for it. Once a session has started (a status below 400) it is forgotten, so the code is dead even
 * in the browser that had it accepted. While none has, the login is remembered with its code for
 * that browser's retry with the same code.
 */
export async function startSessionOnce<T extends { status: number }>(
  verified: { digits: string; profile: VisionProfile },
  code: string | undefined,
  start: () => Promise<T>,
): Promise<T> {
  let started = false;
  try {
    const session = await start();
    started = session.status < 400;
    return session;
  } finally {
    try {
      if (started) await forgetAcceptedLogin(verified.digits);
      else if (code) await rememberAcceptedLogin(verified.digits, code, verified.profile);
    } catch (error) {
      logEvent("warn", "otp.accepted_cache_failed", errorFields(error));
    }
  }
}

export async function issueContinuationToken(digits: string, profile: VisionProfile): Promise<string | null> {
  const token = randomBytes(24).toString("hex");
  const sealed = await seal({ digits, profile });
  if (!sealed) return null;
  await kvSet(continuationKey(token), sealed, ACCEPTED_TTL_MS);
  return token;
}

export async function consumeContinuationToken(
  token: string,
  digits: string,
): Promise<VisionProfile | null> {
  const key = continuationKey(token.trim());
  const record = await unseal<{ digits: string; profile: VisionProfile }>(await kvGet(key));
  if (!record || record.digits !== digits || !record.profile) return null;
  await kvDel(key);
  return record.profile;
}

export function acceptedCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: Math.ceil(ACCEPTED_TTL_MS / 1000),
  };
}
