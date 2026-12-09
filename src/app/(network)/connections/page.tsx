import { PageHeader } from "@/components/ui/section";
import { NetworkView } from "@/features/network/network-view";

export default function ConnectionsPage() {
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
