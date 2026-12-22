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

export function attachTatvaOpsSessionCookies(
  response: NextResponse,
  session: {
    accessToken: string | null | undefined;
    refreshToken?: string | null;
    userId?: string | null;
    issuer?: string;
  },
) {
  const access = session.accessToken?.trim() ?? "";
  if (access.length < 20 || access.length > 3500) return response;
  const issuer = (session.issuer ?? tatvaIdentityIssuer()).toLowerCase();
  const opts = cookieOptions();
  response.cookies.set(TATVA_OPS_ACCESS_COOKIE, access, opts);
  response.cookies.set(TATVA_OPS_ISSUER_COOKIE, issuer, opts);
  const refresh = session.refreshToken?.trim() ?? "";
  if (refresh.length >= 20) response.cookies.set(TATVA_OPS_REFRESH_COOKIE, refresh, opts);
  const userId = session.userId?.trim() ?? "";
  if (userId) response.cookies.set(TATVA_OPS_USER_COOKIE, userId, opts);
  return response;
}

export function clearTatvaOpsSessionCookies(response: NextResponse) {
  const opts = cookieOptions(0);
  for (const name of [
    TATVA_OPS_ACCESS_COOKIE,
    TATVA_OPS_REFRESH_COOKIE,
    TATVA_OPS_USER_COOKIE,
    TATVA_OPS_ISSUER_COOKIE,
  ]) {
    response.cookies.set(name, "", opts);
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
  if (accessToken.length < 20 || !issuer) return null;
  const expected = tatvaIdentityIssuer(env);
  if (issuer !== expected) return null;
  return {
    accessToken,
    refreshToken: jar.get(TATVA_OPS_REFRESH_COOKIE)?.value?.trim() || null,
    userId: jar.get(TATVA_OPS_USER_COOKIE)?.value?.trim() || null,
    issuer,
  };
}
