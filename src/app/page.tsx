import type { Metadata } from "next";
import { MarketingHome } from "@/features/marketing/home";
import { getHomePayload } from "@/features/marketing/home-data";
import { SessionProvider } from "@/components/providers/session-provider";
import { FeatureFlagsProvider } from "@/components/providers/feature-flags-provider";
import { ViewerConnectionsProvider } from "@/components/providers/viewer-connections-provider";
import { AppShell } from "@/components/layout/app-shell";
import { getViewerConnections } from "@/lib/data/network";
import { getAuthContext } from "@/lib/data/query";
import { getFeatureFlags } from "@/lib/features/flags";
import { currentTatvaOpsAppOrigin } from "@/lib/tatva-ops/stack";

export const revalidate = 60;

export const metadata: Metadata = {
  title: { absolute: "Tatva IDENTITI · Professional identity for the built world" },
};

export default async function HomePage() {
  // The posts shelf needs to know the viewer (blocked and muted authors are left out), so the
  // payload starts as soon as the session resolves; the switches load alongside both.
  const sessionRead = getAuthContext();
  const [session, payload, flags, connections] = await Promise.all([
    sessionRead,
    sessionRead.then((viewer) => getHomePayload(viewer.userId)),
    getFeatureFlags(),
    // As in the (network) layout, so the member navigation's Network dot shows here too.
    getViewerConnections(),
  ]);
  // This deployment's TatvaOps web host (production only on the production stack), for the Tatva
  // apps launcher, the footer list and the TatvaOps ads.
  const opsOrigin = currentTatvaOpsAppOrigin();
  return (
    <SessionProvider value={session}>
      {/* Same switch context as the (network) layout, so header and footer links honour /admin/features here too. */}
      <FeatureFlagsProvider value={flags}>
        <ViewerConnectionsProvider value={connections}>
          <AppShell bleed opsOrigin={opsOrigin}>
            <MarketingHome {...payload} signedIn={Boolean(session.userId)} opsOrigin={opsOrigin} />
          </AppShell>
        </ViewerConnectionsProvider>
      </FeatureFlagsProvider>
    </SessionProvider>
  );
}
