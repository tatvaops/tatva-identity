import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/section";
import { NetworkHub } from "@/features/network/network-hub";
import { NETWORK_HUB_KEY } from "@/features/network/network-hub-model";
import { NetworkView } from "@/features/network/network-view";
import { isFeatureEnabled } from "@/lib/features/flags";

export const metadata: Metadata = { title: "Followers" };

export default async function FollowersPage() {
  // messaging-network-hub: the followers list inside the network hub.
  if (await isFeatureEnabled(NETWORK_HUB_KEY)) return <NetworkHub section="followers" />;
  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title="Followers"
        body="People who follow your passport see your public updates."
      />
      <NetworkView focus="followers" />
    </div>
  );
}
