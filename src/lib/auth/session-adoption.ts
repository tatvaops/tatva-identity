/**
 * Which existing Supabase Auth user a verified WhatsApp sign-in may take over.
 *
 * The sign-in email (phone_91<digits>@tatvaops.local) is predictable, so a row
 * that merely carries it proves nothing: someone could have created it first
 * (public sign-up, a leaked admin path) and set a password. A row is adopted
 * only when something that its holder could not forge ties it to this phone:
 *
 * - app_metadata written by the service role (`identiti_auth` + `identity_key`);
 *   members cannot write app_metadata, or
 * - a confirmed phone equal to the verified number (Supabase confirms a phone
 *   only by SMS OTP or through the admin API).
 *
 * Rows created by earlier versions of this code carry only user_metadata
 * (identity_key / phone). user_metadata is writable by the account holder, so
 * such a row is adopted only after a repair: a fresh random password (cutting
 * off any password someone set) and the app_metadata marker.
 */

export const IDENTITI_AUTH_MARKER = "whatsapp-otp";

export type AuthUserLike = {
  id: string;
  email?: string | null;
  phone?: string | null;
  phone_confirmed_at?: string | null;
  app_metadata?: Record<string, unknown> | null;
  user_metadata?: Record<string, unknown> | null;
};

export type ExpectedIdentity = {
  /** Synthetic sign-in email for the phone. */
  email: string;
  /** E.164, for example +919876543210. */
  phone: string;
  /** phone:+91... */
  identityKey: string;
};

export type AdoptionDecision =
  /** Marked by the service role for this phone: issue the session. */
  | "adopt"
  /** Confirmed phone matches; stamp the marker, then issue the session. */
  | "adopt_and_mark"
  /** Legacy row tied to the phone only by user-editable metadata: reset its password and mark it first. */
  | "repair"
  /** Not provably this person's account: refuse. */
  | "refuse";

/** Supabase stores phones without the leading "+". */
export function samePhone(a: string | null | undefined, b: string | null | undefined) {
  const left = (a ?? "").replace(/\D/g, "");
  const right = (b ?? "").replace(/\D/g, "");
  return left.length >= 10 && left === right;
}

function text(value: unknown) {
  return typeof value === "string" ? value : null;
}

export function appMetadataMarker(identityKey: string, existing?: Record<string, unknown> | null) {
  return { ...(existing ?? {}), identiti_auth: IDENTITI_AUTH_MARKER, identity_key: identityKey };
}

export function assessExistingAuthUser(user: AuthUserLike | null | undefined, expected: ExpectedIdentity): AdoptionDecision {
  if (!user?.id) return "refuse";
  if ((user.email ?? "").toLowerCase() !== expected.email.toLowerCase()) return "refuse";

  const app = user.app_metadata ?? {};
  const markedKey = text(app.identity_key);
  if (text(app.identiti_auth) === IDENTITI_AUTH_MARKER) {
    // A marker for a different phone means this row belongs to someone else.
    return markedKey === expected.identityKey ? "adopt" : "refuse";
  }
  if (markedKey && markedKey !== expected.identityKey) return "refuse";

  if (user.phone && user.phone_confirmed_at && samePhone(user.phone, expected.phone)) return "adopt_and_mark";
  // A different confirmed phone on this row: not ours.
  if (user.phone && user.phone_confirmed_at && !samePhone(user.phone, expected.phone)) return "refuse";

  const meta = user.user_metadata ?? {};
  const metaMatches = text(meta.identity_key) === expected.identityKey || samePhone(text(meta.phone), expected.phone);
  return metaMatches ? "repair" : "refuse";
}

/** Auth error codes that mean "a user with this email or phone already exists". */
export function authConflict(error: { code?: string | null; message?: string | null } | null | undefined): "email" | "phone" | null {
  if (!error) return null;
  if (error.code === "email_exists" || error.code === "user_already_exists") return "email";
  if (error.code === "phone_exists") return "phone";
  // Older GoTrue versions return no code; fall back to the message.
  const message = error.message ?? "";
  if (/phone/i.test(message) && /already|registered|exists/i.test(message)) return "phone";
  if (/already|registered|exists/i.test(message)) return "email";
  return null;
}

/** 32 random bytes as hex: a password nobody knows, used to cut off legacy passwords. */
export function randomUnusablePassword() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
