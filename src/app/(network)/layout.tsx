import type { ReactNode } from "react";
import { SessionProvider } from "@/components/providers/session-provider";
import { FeatureFlagsProvider } from "@/components/providers/feature-flags-provider";
import { ViewerConnectionsProvider } from "@/components/providers/viewer-connections-provider";
import { AppShell } from "@/components/layout/app-shell";
import { OnboardingBanner } from "@/components/layout/onboarding-banner";
import { getViewerConnections } from "@/lib/data/network";
import { getAuthContext } from "@/lib/data/query";
import { getFeatureFlags } from "@/lib/features/flags";

export default async function NetworkLayout({ children }: { children: ReactNode }) {
  const [session, flags, connections] = await Promise.all([getAuthContext(), getFeatureFlags(), getViewerConnections()]);
  return (
    <SessionProvider value={session}>
      <FeatureFlagsProvider value={flags}>
        <ViewerConnectionsProvider value={connections}>
          {/*
            The member shell shows the notice above the member's own pages only (app chrome,
            not Messages, Settings or the passport editor). OnboardingBanner renders nothing
            for visitors, for members who already chose a public link, after a dismissal, or
            with its switches off.
          */}
          <AppShell notice={<OnboardingBanner />}>{children}</AppShell>
        </ViewerConnectionsProvider>
      </FeatureFlagsProvider>
    </SessionProvider>
  );
}
