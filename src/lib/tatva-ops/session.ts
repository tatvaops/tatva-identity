import { accessTokenNeedsRefresh, parseVisionProfile, visionRefreshToken } from "@/lib/auth/tatva-vision";
import { loadTatvaTokens, storeTatvaTokens } from "@/lib/auth/pm-identity";
import { normalizeIndianMobile } from "@/lib/auth/phone";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import { readTatvaOpsSession } from "@/lib/tatva-ops/session-cookies";
import { assertSameStackToken } from "@/lib/tatva-ops/projects";

export type TatvaCallerSession = {
  accessToken: string;
  refreshToken: string | null;
  userId: string;
  issuer: string;
  phoneDigits: string | null;
};

async function signedInPhoneDigits(): Promise<string | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return normalizeIndianMobile(user?.phone ?? "") ?? null;
}

/**
 * Signed-in TatvaOps caller for this stack. Refreshes the access token about
 * 30 seconds before expiry. A token minted by the other stack is refused.
 */
export async function loadTatvaCallerSession(): Promise<TatvaCallerSession | null> {
  const session = await readTatvaOpsSession();
  if (!session?.userId) return null;

  const admin = createAdminSupabase();
  const stored = admin ? await loadTatvaTokens(admin, session.issuer, session.userId) : null;
  let accessToken = stored?.accessToken || session.accessToken;
  let refreshToken = stored?.refreshToken || session.refreshToken;
  if (!accessToken || !assertSameStackToken(accessToken)) return null;

  if (refreshToken && accessTokenNeedsRefresh(accessToken)) {
    const refreshed = await visionRefreshToken(refreshToken);
    if (!refreshed.ok) return null;
    const next = parseVisionProfile(refreshed.json, refreshed.headers);
    if (!next.token) return null;
    accessToken = next.token;
    refreshToken = next.refreshToken ?? refreshToken;
    if (!assertSameStackToken(accessToken)) return null;
    if (admin) {
      await storeTatvaTokens(admin, {
        issuer: session.issuer,
        pmUserId: session.userId,
        accessToken,
        refreshToken,
      });
    }
  }

  return {
    accessToken,
    refreshToken,
    userId: session.userId,
    issuer: session.issuer,
    phoneDigits: await signedInPhoneDigits(),
  };
}
