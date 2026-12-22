import type { Metadata } from "next";
import { NetworkHub } from "@/features/network/network-hub";
import { NETWORK_HUB_KEY, parseNetworkSection } from "@/features/network/network-hub-model";
import { NetworkView } from "@/features/network/network-view";
import { PageHeader } from "@/components/ui/section";
import { isFeatureEnabled } from "@/lib/features/flags";

export const metadata: Metadata = { title: "My network" };

export default async function NetworkPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const [{ tab }, hubOn] = await Promise.all([searchParams, isFeatureEnabled(NETWORK_HUB_KEY)]);
  // messaging-network-hub: an overview with what is waiting first; ?tab= opens one full list.
  if (hubOn) return <NetworkHub section={parseNetworkSection(tab)} />;
  return (
    <div>
      <PageHeader
        eyebrow="IDENTITI"
        title="My network"
        body="Connections, requests, followers, and people you have worked with."
      />
      <NetworkView focus={Array.isArray(tab) ? tab[0] : tab} />
    </div>
  );
}
