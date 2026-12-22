import type { ReactNode } from "react";
import { SessionProvider } from "@/components/providers/session-provider";
import { AppShell } from "@/components/layout/app-shell";
import { TatvaOpsAd } from "@/features/marketing/tatvaops-ad";
import { getAuthContext } from "@/lib/data/query";
import { currentTatvaOpsAppOrigin } from "@/lib/tatva-ops/stack";

export default async function NetworkLayout({ children }: { children: ReactNode }) {
  const session = await getAuthContext();
  const opsOrigin = currentTatvaOpsAppOrigin();
  return (
    <SessionProvider value={session}>
      <AppShell
        opsOrigin={opsOrigin}
        ad={<TatvaOpsAd placement="network" variant="panel" opsOrigin={opsOrigin} />}
      >
        {children}
      </AppShell>
    </SessionProvider>
  );
}
