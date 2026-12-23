import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { deleteTatvaTokens, findPmIdentityForProfile } from "@/lib/auth/pm-identity";
import { errorFields, logEvent } from "@/lib/observability/log";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { tatvaIdentityIssuer } from "@/lib/tatva-ops/stack";

/**
 * HttpOnly cookies for the TatvaOps WhatsApp session. Bound to the issuer host
 * so a devopsapi token is never reused against opsapi (and the reverse).
 */
export const TATVA_OPS_ACCESS_COOKIE = "tatva_ops_access";
export const TATVA_OPS_REFRESH_COOKIE = "tatva_ops_refresh";
export const TATVA_OPS_USER_COOKIE = "tatva_ops_user";
export const TATVA_OPS_ISSUER_COOKIE = "tatva_ops_issuer";
/** All four, as sign-out clears them. */
export const TATVA_OPS_SESSION_COOKIES = [
  TATVA_OPS_ACCESS_COOKIE,
  TATVA_OPS_REFRESH_COOKIE,
  TATVA_OPS_USER_COOKIE,
  TATVA_OPS_ISSUER_COOKIE,
] as const;

const MAX_AGE = 60 * 60 * 24 * 14; // 14 days
/** Stay under the 4096-byte browser cookie limit after name and attributes. */
export const TATVA_OPS_COOKIE_VALUE_MAX = 3000;

function cookieOptions(maxAge = MAX_AGE) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export type TatvaOpsSession = {
  accessToken: string;
  refreshToken: string | null;
  userId: string | null;
  issuer: string;
};

function cookieFits(value: string) {
  return value.length >= 20 && value.length <= TATVA_OPS_COOKIE_VALUE_MAX;
}

function setCookie(response: NextResponse, name: string, value: string, maxAge = MAX_AGE) {
  try {
    response.cookies.set(name, value, cookieOptions(maxAge));
  } catch {
    // A rejected cookie must never undo a successful IDENTITI sign-in.
  }
}

export function attachTatvaOpsSessionCookies(
  response: NextResponse,
  session: {
    accessToken: string | null | undefined;
    refreshToken?: string | null;
    userId?: string | null;
    issuer?: string;
  },
) {
  const issuer = (session.issuer ?? tatvaIdentityIssuer()).toLowerCase();
  const userId = session.userId?.trim() ?? "";
  if (issuer) setCookie(response, TATVA_OPS_ISSUER_COOKIE, issuer);
  if (userId) setCookie(response, TATVA_OPS_USER_COOKIE, userId);

  const access = session.accessToken?.trim() ?? "";
  if (cookieFits(access)) setCookie(response, TATVA_OPS_ACCESS_COOKIE, access);
  const refresh = session.refreshToken?.trim() ?? "";
  if (cookieFits(refresh)) setCookie(response, TATVA_OPS_REFRESH_COOKIE, refresh);
  return response;
}

export function clearTatvaOpsSessionCookies(response: NextResponse) {
  for (const name of TATVA_OPS_SESSION_COOKIES) {
    setCookie(response, name, "", 0);
  }
  return response;
}

export type EndTatvaOpsSessionOptions = {
  /** The member signing out. Only the token row of the TatvaOps user bound to this profile is deleted. */
  profileId?: string | null;
  /** Defaults to the request's cookies() jar. */
  cookieStore?: { delete(name: string): unknown };
  /** Service-role client for the token store. Defaults to createAdminSupabase(). */
  admin?: SupabaseClient | null;
  findBinding?: typeof findPmIdentityForProfile;
  deleteTokens?: typeof deleteTatvaTokens;
};

/**
 * Ends the TatvaOps session at sign-out, so nothing is left behind on a shared
 * phone: deletes the four cookies, then the stored token row of the TatvaOps
 * user bound to the member's own profile. Never a row the cookies name, since
 * a member can edit those. Call it before Supabase sign-out, while the member
 * is still known. Never throws: a step that fails is logged and the rest runs.
 */
export async function endTatvaOpsSession(options: EndTatvaOpsSessionOptions = {}): Promise<void> {
  try {
    const jar = options.cookieStore ?? (await cookies());
    for (const name of TATVA_OPS_SESSION_COOKIES) {
      try {
        jar.delete(name);
      } catch (error) {
        logEvent("warn", "tatva.session_end_failed", { step: "delete_cookie", ...errorFields(error) });
      }
    }
  } catch (error) {
    logEvent("warn", "tatva.session_end_failed", { step: "read_cookies", ...errorFields(error) });
  }

  const profileId = options.profileId?.trim();
  if (!profileId) return;
  try {
    const admin = options.admin === undefined ? createAdminSupabase() : options.admin;
    if (!admin) return;
    const binding = await (options.findBinding ?? findPmIdentityForProfile)(admin, profileId);
    if (!binding || binding === "unavailable" || binding.profile_id !== profileId) return;
    await (options.deleteTokens ?? deleteTatvaTokens)(admin, binding.pm_issuer, binding.pm_user_id);
  } catch (error) {
    logEvent("warn", "tatva.session_end_failed", { step: "delete_tokens", ...errorFields(error) });
  }
}

/** The parts of a Supabase auth client that sign-out uses. */
export type SignOutAuthClient = {
  getUser: () => Promise<{ data: { user: { id: string } | null } }>;
  signOut: () => Promise<{ error: { message: string } | null }>;
};

/**
 * Sign-out in the order that leaves nothing behind: look up the member, end
 * their TatvaOps session (the cookies and their stored token), then end the
 * Supabase session, whose result is returned. Without the member the cookies
 * are still cleared. A failed lookup or cleanup is logged and never stops the
 * Supabase sign-out.
 */
export async function signOutWithTatvaOps(
  auth: SignOutAuthClient,
  endSession: (options: EndTatvaOpsSessionOptions) => Promise<void> = endTatvaOpsSession,
): Promise<{ error: { message: string } | null }> {
  let profileId: string | null = null;
  try {
    profileId = (await auth.getUser()).data.user?.id ?? null;
  } catch (error) {
    logEvent("warn", "auth.sign_out_cleanup_failed", { step: "get_user", ...errorFields(error) });
  }
  try {
    await endSession({ profileId });
  } catch (error) {
    logEvent("warn", "auth.sign_out_cleanup_failed", { step: "end_tatva_ops", ...errorFields(error) });
  }
  return auth.signOut();
}

/**
 * Read the TatvaOps session only when the cookie issuer matches this
 * deployment's stack. Mismatch ⇒ treat as absent (no cross-stack token use).
 */
export async function readTatvaOpsSession(
  env: Record<string, string | undefined> = process.env,
): Promise<TatvaOpsSession | null> {
  const jar = await cookies();
  const accessToken = jar.get(TATVA_OPS_ACCESS_COOKIE)?.value?.trim() ?? "";
  const issuer = jar.get(TATVA_OPS_ISSUER_COOKIE)?.value?.trim().toLowerCase() ?? "";
  const userId = jar.get(TATVA_OPS_USER_COOKIE)?.value?.trim() || null;
  if (!issuer || (!userId && accessToken.length < 20)) return null;
  const expected = tatvaIdentityIssuer(env);
  if (issuer !== expected) return null;
  return {
    accessToken,
    refreshToken: jar.get(TATVA_OPS_REFRESH_COOKIE)?.value?.trim() || null,
    userId,
    issuer,
  };
}
