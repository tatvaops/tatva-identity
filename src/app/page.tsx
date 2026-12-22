import { MarketingHome } from "@/features/marketing/home";
import { SessionProvider } from "@/components/providers/session-provider";
import { AppShell } from "@/components/layout/app-shell";
import { getMarketingHomePayload } from "@/lib/data/marketing-home";
import { getAuthContext } from "@/lib/data/query";
import { currentTatvaOpsAppOrigin } from "@/lib/tatva-ops/stack";

export const revalidate = 60;

export default async function HomePage() {
  const [session, payload] = await Promise.all([getAuthContext(), getMarketingHomePayload()]);
  const opsOrigin = currentTatvaOpsAppOrigin();
  return (
    <SessionProvider value={session}>
      <AppShell bleed opsOrigin={opsOrigin}>
        <MarketingHome {...payload} opsOrigin={opsOrigin} />
      </AppShell>
    </SessionProvider>
  );
}
