import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const PREFIX = "v1";

function keyBytes(env: Record<string, string | undefined> = process.env): Buffer | null {
  const raw = env.TATVA_TOKEN_ENCRYPTION_KEY?.trim();
  if (raw) {
    if (/^[0-9a-f]{64}$/i.test(raw)) return Buffer.from(raw, "hex");
    const decoded = Buffer.from(raw, "base64");
    if (decoded.length === 32) return decoded;
    return createHash("sha256").update(raw).digest();
  }
  if (env.NODE_ENV === "production") return null;
  const dev = env.OTP_HMAC_SECRET?.trim() || "tatva-token-dev-only";
  return createHash("sha256").update(`tatva-token:${dev}`).digest();
}

/** AES-256-GCM. Returns null when production has no encryption key. */
export function encryptTatvaSecret(plain: string, env: Record<string, string | undefined> = process.env): string | null {
  const key = keyBytes(env);
  if (!key) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, iv.toString("base64url"), tag.toString("base64url"), encrypted.toString("base64url")].join(".");
}

export function decryptTatvaSecret(payload: string, env: Record<string, string | undefined> = process.env): string | null {
  const key = keyBytes(env);
  if (!key) return null;
  const parts = payload.split(".");
  if (parts.length !== 4) return null;
  const [prefix, ivPart, tagPart, dataPart] = parts;
  if (prefix !== PREFIX || !ivPart || !tagPart || !dataPart) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivPart, "base64url"));
    decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(dataPart, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
