import { MarketingHome } from "@/features/marketing/home";
import { SessionProvider } from "@/components/providers/session-provider";
import { AppShell } from "@/components/layout/app-shell";
import { getMarketingHomePayload } from "@/lib/data/marketing-home";
import { getAuthContext } from "@/lib/data/query";

export const revalidate = 60;

export default async function HomePage() {
  const [session, payload] = await Promise.all([getAuthContext(), getMarketingHomePayload()]);
  return (
    <SessionProvider value={session}>
      <AppShell bleed>
        <MarketingHome {...payload} />
      </AppShell>
    </SessionProvider>
  );
}
