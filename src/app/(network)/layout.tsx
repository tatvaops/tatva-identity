import type { ReactNode } from "react";
import { SessionProvider } from "@/components/providers/session-provider";
import { FeatureFlagsProvider } from "@/components/providers/feature-flags-provider";
import { ViewerConnectionsProvider } from "@/components/providers/viewer-connections-provider";
import { AppShell } from "@/components/layout/app-shell";
import { OnboardingBanner } from "@/components/layout/onboarding-banner";
import { TATVAOPS_ADS_FEATURE } from "@/components/layout/shell-nav";
import { TatvaOpsAd } from "@/features/marketing/tatvaops-ad";
import { getViewerConnections } from "@/lib/data/network";
import { getAuthContext } from "@/lib/data/query";
import { getFeatureFlags } from "@/lib/features/flags";
import { featureEnabled } from "@/lib/features/resolve";
import { currentTatvaOpsAppOrigin } from "@/lib/tatva-ops/stack";

export default async function NetworkLayout({ children }: { children: ReactNode }) {
  const [session, flags, connections] = await Promise.all([getAuthContext(), getFeatureFlags(), getViewerConnections()]);
  // Links only: the TatvaOps web app of this deployment's stack (production only on production).
  const opsOrigin = currentTatvaOpsAppOrigin();
  return (
    <SessionProvider value={session}>
      <FeatureFlagsProvider value={flags}>
        <ViewerConnectionsProvider value={connections}>
          {/*
            The member shell shows the notice above the member's own pages only (app chrome,
            not Messages, Settings or the passport editor). OnboardingBanner renders nothing
            for visitors, for members who already chose a public link, after a dismissal, or
            with its switches off.
            The TatvaOps ad goes after the page (not on onboarding or the inbox, see showsShellAd)
            and is not sent at all while the ads switch is off.
          */}
          <AppShell
            notice={<OnboardingBanner />}
            opsOrigin={opsOrigin}
            ad={
              featureEnabled(flags, TATVAOPS_ADS_FEATURE) ? (
                <TatvaOpsAd placement="network" variant="panel" opsOrigin={opsOrigin} />
              ) : undefined
            }
          >
            {children}
          </AppShell>
        </ViewerConnectionsProvider>
      </FeatureFlagsProvider>
    </SessionProvider>
  );
}
