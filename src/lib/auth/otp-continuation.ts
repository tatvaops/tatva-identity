import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { kvDel, kvGet, kvSet } from "@/lib/auth/kv";
import { decryptTatvaSecret, encryptTatvaSecret } from "@/lib/auth/tatva-token-crypto";
import type { VisionProfile } from "@/lib/auth/tatva-vision";
import { tatvaIdentityIssuer } from "@/lib/tatva-ops/stack";

export const OTP_ACCEPTED_COOKIE = "tatva_otp_accepted";
const ACCEPTED_TTL_MS = 5 * 60 * 1000;
const CACHE_TTL_MS = 10 * 60 * 1000;

type AcceptedRecord = {
  codeHash: string;
  profile: VisionProfile;
};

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

export async function rememberAcceptedLogin(digits: string, code: string, profile: VisionProfile) {
  const secret = proofSecret() ?? "tatva-otp-proof-dev-only";
  const sealed = await seal({ codeHash: codeHash(digits, code, secret), profile } satisfies AcceptedRecord);
  if (!sealed) return;
  await kvSet(acceptedKey(digits), sealed, CACHE_TTL_MS);
}

export async function recallAcceptedLogin(digits: string, code: string): Promise<VisionProfile | null> {
  const secret = proofSecret() ?? "tatva-otp-proof-dev-only";
  const record = await unseal<AcceptedRecord>(await kvGet(acceptedKey(digits)));
  if (!record?.profile || !record.codeHash) return null;
  if (!hashesEqual(record.codeHash, codeHash(digits, code, secret))) return null;
  return record.profile;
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
