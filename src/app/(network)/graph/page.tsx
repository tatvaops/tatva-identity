import { redirect } from "next/navigation";
import { WorkGraphView } from "@/features/graph/work-graph";
import { PageHeader } from "@/components/ui/section";
import { getAuthContext } from "@/lib/data/query";
import { getWorkGraph } from "@/lib/data/workspace";

export default async function GraphPage() {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/graph");
  const graph = await getWorkGraph(session.userId);
  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        title="Work graph"
        body="People, organisations, and projects linked through opted-in contributions and public membership. It is not a popularity score."
      />
      <WorkGraphView
        self={session.profile}
        workedWith={graph.workedWith}
        colleagues={graph.colleagues}
        organisations={graph.organisations}
        projects={graph.projects}
      />
    </div>
  );
}
