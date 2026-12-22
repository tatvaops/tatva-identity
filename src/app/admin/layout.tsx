import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TATVAOPS_ADS_FEATURE } from "@/components/layout/shell-nav";
import { FeatureFlagsProvider } from "@/components/providers/feature-flags-provider";
import { SessionProvider } from "@/components/providers/session-provider";
import { AdminDenied, AdminShell } from "@/features/admin/admin-shell";
import { requirePlatformAdmin } from "@/lib/admin/access";
import { isPlatformAdminOpenToSignedIn } from "@/lib/admin/bootstrap";
import { listAdminChoices, loadAdminStats } from "@/lib/admin/data";
import { TatvaOpsAd } from "@/features/marketing/tatvaops-ad";
import { getFeatureFlags } from "@/lib/features/flags";
import { featureEnabled } from "@/lib/features/resolve";
import { currentTatvaOpsAppOrigin } from "@/lib/tatva-ops/stack";

export const metadata: Metadata = {
  title: "Operations",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const auth = await requirePlatformAdmin();
  if (!auth.ctx.userId || !auth.ctx.profile) {
    redirect("/auth/sign-in?next=/admin");
  }
  if (auth.denied) {
    return <AdminDenied message={auth.error} profileId={auth.ctx.userId} />;
  }
  const [choices, stats, flags] = await Promise.all([listAdminChoices(), loadAdminStats(), getFeatureFlags()]);
  // Links only: the TatvaOps web app of this deployment's stack (production only on production).
  const opsOrigin = currentTatvaOpsAppOrigin();
  const badges = {
    verifications: stats?.pendingVerifications ?? 0,
    journals: stats?.pendingSiteJournals ?? 0,
    moderation: stats?.openReports ?? 0,
    contacts:
      (stats?.vendorContacts ?? 0) + (stats?.jobApplications ?? 0) + (stats?.gigApplications ?? 0),
  };
  return (
    <SessionProvider
      value={{
        userId: auth.ctx.userId,
        profile: auth.ctx.profile,
        configured: true,
        isPlatformAdmin: true,
        unreadNotificationCount: auth.ctx.unreadNotificationCount,
        unreadMessageCount: auth.ctx.unreadMessageCount,
      }}
    >
      {/* The /admin/features switches, so the Tatva apps launcher and the TatvaOps ads follow them here too. */}
      <FeatureFlagsProvider value={flags}>
        <AdminShell
          profile={auth.ctx.profile}
          choices={choices}
          badges={badges}
          opsOrigin={opsOrigin}
          ad={
            featureEnabled(flags, TATVAOPS_ADS_FEATURE) ? (
              <TatvaOpsAd placement="admin" variant="strip" opsOrigin={opsOrigin} />
            ) : undefined
          }
        >
          {isPlatformAdminOpenToSignedIn() ? (
            <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
              Development open mode: every signed-in account on this machine is an operator because
              PLATFORM_ADMIN_OPEN=true. Production builds ignore that setting and admit named operators only.
            </p>
          ) : null}
          {children}
        </AdminShell>
      </FeatureFlagsProvider>
    </SessionProvider>
  );
}
