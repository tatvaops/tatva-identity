import type { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { tatvaIdentityIssuer } from "@/lib/tatva-ops/stack";

/**
 * HttpOnly cookies for the TatvaOps WhatsApp session. Bound to the issuer host
 * so a devopsapi token is never reused against opsapi (and the reverse).
 */
export const TATVA_OPS_ACCESS_COOKIE = "tatva_ops_access";
export const TATVA_OPS_REFRESH_COOKIE = "tatva_ops_refresh";
export const TATVA_OPS_USER_COOKIE = "tatva_ops_user";
export const TATVA_OPS_ISSUER_COOKIE = "tatva_ops_issuer";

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
  for (const name of [
    TATVA_OPS_ACCESS_COOKIE,
    TATVA_OPS_REFRESH_COOKIE,
    TATVA_OPS_USER_COOKIE,
    TATVA_OPS_ISSUER_COOKIE,
  ]) {
    setCookie(response, name, "", 0);
  }
  return response;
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
