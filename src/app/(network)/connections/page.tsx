import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/section";
import { NetworkHub } from "@/features/network/network-hub";
import { NETWORK_HUB_KEY } from "@/features/network/network-hub-model";
import { NetworkView } from "@/features/network/network-view";
import { isFeatureEnabled } from "@/lib/features/flags";

export const metadata: Metadata = { title: "Connections" };

export default async function ConnectionsPage() {
  // messaging-network-hub: the connections list inside the network hub (Message, Remove connection).
  if (await isFeatureEnabled(NETWORK_HUB_KEY)) return <NetworkHub section="connections" />;
  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title="Connections"
        body="People who accepted your request, or whose request you accepted."
      />
      <NetworkView focus="connections" />
    </div>
  );
}
