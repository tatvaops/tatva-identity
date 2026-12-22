import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import { FeatureFlagsProvider } from "@/components/providers/feature-flags-provider";
import { SessionProvider } from "@/components/providers/session-provider";
import { ViewerConnectionsProvider } from "@/components/providers/viewer-connections-provider";
import { getViewerConnections } from "@/lib/data/network";
import { getAuthContext } from "@/lib/data/query";
import { getFeatureFlags } from "@/lib/features/flags";
import { currentTatvaOpsAppOrigin } from "@/lib/tatva-ops/stack";
import { NotFoundBody } from "./(network)/not-found-body";

/** Without this the tab keeps the site name, as if the address had loaded. */
export const metadata: Metadata = { title: "Page not found" };

/**
 * A missing page keeps the site around it: the same header, phone tab bar and
 * footer as every network page (this file sits outside the (network) layout,
 * so it builds the shell itself, as the home page does).
 */
export default async function NotFound() {
  const [session, flags, connections] = await Promise.all([getAuthContext(), getFeatureFlags(), getViewerConnections()]);
  return (
    <SessionProvider value={session}>
      <FeatureFlagsProvider value={flags}>
        <ViewerConnectionsProvider value={connections}>
          <AppShell opsOrigin={currentTatvaOpsAppOrigin()}>
            <div className="flex items-center justify-center py-8 sm:py-14">
              <NotFoundBody />
            </div>
          </AppShell>
        </ViewerConnectionsProvider>
      </FeatureFlagsProvider>
    </SessionProvider>
  );
}