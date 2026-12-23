import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  accessTokenNeedsRefresh,
  parseVisionProfile,
  visionExplicitUserId,
  visionRefreshToken,
} from "@/lib/auth/tatva-vision";
import {
  findPmIdentityForProfile,
  loadTatvaTokens,
  storeTatvaTokens,
  type PmIdentityRow,
  type StoredTatvaTokens,
} from "@/lib/auth/pm-identity";
import { normalizeIndianMobile } from "@/lib/auth/phone";
import { logEvent } from "@/lib/observability/log";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import { isTatvaObjectId } from "@/lib/tatva-ops/paths";
import { readTatvaOpsSession, type TatvaOpsSession } from "@/lib/tatva-ops/session-cookies";
import { assertSameStackToken } from "@/lib/tatva-ops/projects";

export type TatvaCallerSession = {
  accessToken: string;
  refreshToken: string | null;
  /** The TatvaOps user bound to the signed-in member's profile. Never the cookie's value. */
  userId: string;
  issuer: string;
  /** The WhatsApp number recorded with that binding at sign-in, not the Supabase account's phone. */
  phoneDigits: string | null;
  /** The signed-in member's profile, which the TatvaOps user is bound to. */
  profileId: string;
};

/** The signed-in Supabase user, as far as this module needs it. */
export type SignedInMember = { id: string };

/** What a token refresh gave back: the new tokens, and the TatvaOps user the answer names, if it names one. */
export type RefreshedTatvaTokens = StoredTatvaTokens & { userId: string | null };

/** Everything loadTatvaCallerSession reads or writes, passed in so tests need no request or database. */
export type TatvaCallerSessionDeps = {
  getUser: () => Promise<SignedInMember | null>;
  readCookies: () => Promise<TatvaOpsSession | null>;
  admin: SupabaseClient | null;
  findBinding: (admin: SupabaseClient, profileId: string) => Promise<PmIdentityRow | null | "unavailable">;
  loadTokens: (admin: SupabaseClient, issuer: string, pmUserId: string) => Promise<StoredTatvaTokens | null>;
  storeTokens: (
    admin: SupabaseClient,
    row: { issuer: string; pmUserId: string; accessToken: string; refreshToken: string | null },
  ) => Promise<void>;
  refresh: (refreshToken: string) => Promise<RefreshedTatvaTokens | null>;
  /** Keys the ids in tatva.session_mismatch warnings (see tatvaSessionLogKey). Null leaves the ids out. */
  logKey: Buffer | null;
};

type MismatchReason =
  | "no_admin_client"
  | "binding_unavailable"
  | "no_binding"
  | "profile_mismatch"
  | "issuer_mismatch"
  | "user_mismatch"
  | "token_user_mismatch";

/** Who is asking: the signed-in member, the cookies they sent, and the key for log references. */
type Caller = { profileId: string; cookie: TatvaOpsSession; logKey: Buffer | null };

/**
 * The key for the ids in tatva.session_mismatch warnings, derived from
 * TATVA_TOKEN_ENCRYPTION_KEY for this use only. Without the server's key,
 * nobody who reads the logs can work a reference back from a guessed id.
 * Null when no key is set: the warnings then carry no ids at all.
 */
export function tatvaSessionLogKey(env: Record<string, string | undefined> = process.env): Buffer | null {
  const secret = env.TATVA_TOKEN_ENCRYPTION_KEY?.trim();
  return secret ? createHmac("sha256", secret).update("tatva-session-log-ref").digest() : null;
}

/** A short keyed reference for logs: under one key the same id always gives the same reference, so warnings can be matched up, but the id itself is never written. */
function logRef(key: Buffer | null, value: string | null | undefined): string | null {
  const raw = value?.trim();
  return key && raw ? createHmac("sha256", key).update(raw).digest("base64url").slice(0, 12) : null;
}

/**
 * Refuse the TatvaOps session and say why. Ids appear only as keyed
 * references; no token or phone number is logged. The claimed user is the one
 * the cookie names or, for token_user_mismatch, the one the token names.
 */
function refuse(
  reason: MismatchReason,
  caller: Caller,
  binding?: PmIdentityRow,
  claimedUserId: string | null = caller.cookie.userId,
): null {
  logEvent("warn", "tatva.session_mismatch", {
    reason,
    profile_ref: logRef(caller.logKey, caller.profileId),
    claimed_user_ref: logRef(caller.logKey, claimedUserId),
    bound_user_ref: logRef(caller.logKey, binding?.pm_user_id),
    issuer: caller.cookie.issuer,
    bound_issuer: binding?.pm_issuer ?? null,
  });
  return null;
}

/**
 * The TatvaOps user bound to the signed-in member, when the cookies agree with
 * that binding: the same issuer, and the same user when the cookie names one.
 * Anything else (no service role, no table yet, no binding, a mismatch) is
 * refused and logged, so editing one's own cookies never reaches another
 * person's TatvaOps data.
 */
async function boundIdentity(
  deps: TatvaCallerSessionDeps,
  caller: Caller,
): Promise<{ admin: SupabaseClient; binding: PmIdentityRow } | null> {
  const { profileId, cookie } = caller;
  const admin = deps.admin;
  if (!admin) return refuse("no_admin_client", caller);
  const binding = await deps.findBinding(admin, profileId);
  if (binding === "unavailable") return refuse("binding_unavailable", caller);
  if (!binding?.pm_user_id) return refuse("no_binding", caller);
  if (binding.profile_id !== profileId) return refuse("profile_mismatch", caller, binding);
  if (binding.pm_issuer.trim().toLowerCase() !== cookie.issuer) {
    return refuse("issuer_mismatch", caller, binding);
  }
  if (cookie.userId && cookie.userId !== binding.pm_user_id) {
    return refuse("user_mismatch", caller, binding);
  }
  return { admin, binding };
}

/** JWT claims that can name the TatvaOps user a token was issued to. */
const TOKEN_USER_CLAIMS = ["sub", "userId", "user_id", "_id", "id"] as const;

/** The TatvaOps user ids a JWT access token's claims name. Only ObjectId-shaped values count; an opaque token names nobody. */
function tokenUserIds(accessToken: string): string[] {
  const parts = accessToken.split(".");
  if (parts.length < 3 || !parts[1]) return [];
  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as unknown;
    if (!claims || typeof claims !== "object") return [];
    const record = claims as Record<string, unknown>;
    return TOKEN_USER_CLAIMS.map((name) => record[name])
      .filter(isTatvaObjectId)
      .map((id) => id.trim());
  } catch {
    return [];
  }
}

function sameUser(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Another TatvaOps user, when the tokens plainly belong to them and not to the
 * bound user: a refresh answer that names someone else, or an access token
 * whose claims name TatvaOps users of whom none is the bound one. Null when
 * they name the bound user, or nobody this can read.
 */
function otherTokenUser(pmUserId: string, accessToken: string, answeredUserId: string | null = null): string | null {
  if (answeredUserId && !sameUser(answeredUserId, pmUserId)) return answeredUserId;
  const named = tokenUserIds(accessToken);
  if (named.length === 0 || named.some((id) => sameUser(id, pmUserId))) return null;
  return named[0] ?? null;
}

/**
 * loadTatvaCallerSession with its reads and writes passed in. Null unless
 * TatvaOps cookies for this stack are present, a member is signed in, the
 * cookies agree with the member's binding, and the tokens belong to the bound
 * TatvaOps user. Stored tokens are read and written for that user only. The
 * cookies are read first: it costs nothing, while asking Supabase for the
 * member is a network call that members without TatvaOps cookies never need.
 */
export async function resolveTatvaCallerSession(deps: TatvaCallerSessionDeps): Promise<TatvaCallerSession | null> {
  const cookie = await deps.readCookies();
  if (!cookie) return null;
  const member = await deps.getUser();
  if (!member?.id) return null;

  const caller: Caller = { profileId: member.id, cookie, logKey: deps.logKey };
  const bound = await boundIdentity(deps, caller);
  if (!bound) return null;
  const { admin, binding } = bound;
  const issuer = binding.pm_issuer;
  const pmUserId = binding.pm_user_id;

  // One pair from one place: the stored pair when there is one, else the
  // cookie pair. A stored access token is never paired with a refresh token
  // from the cookies (or the reverse), which could be left over from whoever
  // used this browser before.
  const stored = await deps.loadTokens(admin, issuer, pmUserId);
  const pair = stored ?? { accessToken: cookie.accessToken, refreshToken: cookie.refreshToken };
  let accessToken = pair.accessToken;
  let refreshToken = pair.refreshToken;
  if (!accessToken || !assertSameStackToken(accessToken)) return null;
  const named = otherTokenUser(pmUserId, accessToken);
  if (named) return refuse("token_user_mismatch", caller, binding, named);

  if (refreshToken && accessTokenNeedsRefresh(accessToken)) {
    const next = await deps.refresh(refreshToken);
    if (!next) return null;
    accessToken = next.accessToken;
    refreshToken = next.refreshToken ?? refreshToken;
    if (!assertSameStackToken(accessToken)) return null;
    const answered = otherTokenUser(pmUserId, accessToken, next.userId);
    if (answered) return refuse("token_user_mismatch", caller, binding, answered);
    await deps.storeTokens(admin, { issuer, pmUserId, accessToken, refreshToken });
  }

  return {
    accessToken,
    refreshToken,
    userId: pmUserId,
    issuer,
    phoneDigits: normalizeIndianMobile(binding.phone_e164 ?? "") ?? null,
    profileId: member.id,
  };
}

async function signedInMember(): Promise<SignedInMember | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? { id: user.id } : null;
}

async function refreshWithVision(refreshToken: string): Promise<RefreshedTatvaTokens | null> {
  const refreshed = await visionRefreshToken(refreshToken);
  if (!refreshed.ok) return null;
  const next = parseVisionProfile(refreshed.json, refreshed.headers);
  if (!next.token) return null;
  // Only a user the answer names explicitly counts: a bare _id on a refresh
  // answer may be its token record's, and must not end a real member's session.
  return { accessToken: next.token, refreshToken: next.refreshToken, userId: visionExplicitUserId(refreshed.json) };
}

/**
 * Signed-in TatvaOps caller for this stack. The TatvaOps user is the one bound
 * to the signed-in member's profile at WhatsApp sign-in, never the cookie's
 * value, and the cookies must agree with that binding. Without the binding
 * (or its table, or the service role) there is no session, nor when the
 * tokens name another TatvaOps user. Refreshes the access token about 30
 * seconds before expiry. A token minted by the other stack is refused.
 */
export async function loadTatvaCallerSession(): Promise<TatvaCallerSession | null> {
  return resolveTatvaCallerSession({
    getUser: signedInMember,
    readCookies: readTatvaOpsSession,
    admin: createAdminSupabase(),
    findBinding: findPmIdentityForProfile,
    loadTokens: loadTatvaTokens,
    storeTokens: storeTatvaTokens,
    refresh: refreshWithVision,
    logKey: tatvaSessionLogKey(),
  });
}
