import { cookies } from "next/headers";
import { HandleNudge } from "@/components/layout/handle-nudge";
import { HANDLE_NUDGE_COOKIE, HANDLE_NUDGE_FEATURE, MEMBER_NAV_FEATURE } from "@/components/layout/shell-nav";
import { getAuthContext } from "@/lib/data/query";
import { profileNeedsIdentitySetup, profileNeedsPublicHandle } from "@/lib/domain/onboarding";
import { isFeatureEnabled } from "@/lib/features/flags";

/**
 * Feature settings-handle-nudge (inside discovery-member-nav). A member who has named
 * themselves but kept the generated handle ("u-…") is asked to choose a public link, which
 * they do in Settings. Mounted by the (network) layout as the shell's notice: the shell shows
 * it on the member's own pages only, never on the inbox, settings, the passport editor (which
 * asks itself), onboarding or public pages.
 *
 * Nothing for visitors, for members still without a name (the proxy sends them to onboarding),
 * while either switch is off, or for 30 days after this member dismissed it on this device.
 */
export async function OnboardingBanner() {
  const session = await getAuthContext();
  const profile = session.profile;
  if (!session.userId || !profile) return null;
  if (profileNeedsIdentitySetup(profile) || !profileNeedsPublicHandle(profile)) return null;
  const [navOn, nudgeOn, jar] = await Promise.all([
    isFeatureEnabled(MEMBER_NAV_FEATURE),
    isFeatureEnabled(HANDLE_NUDGE_FEATURE),
    cookies(),
  ]);
  if (!navOn || !nudgeOn) return null;
  if (jar.get(HANDLE_NUDGE_COOKIE)?.value === profile.id) return null;
  return <HandleNudge profileId={profile.id} />;
}
