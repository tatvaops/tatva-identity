import { PageHeader } from "@/components/ui/section";
import { NetworkView } from "@/features/network/network-view";

export default function FollowersPage() {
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
