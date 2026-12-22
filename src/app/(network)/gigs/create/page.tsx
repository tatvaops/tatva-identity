import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/section";
import { GigCreateForm } from "@/features/jobs/opportunity-forms";
import { getAuthContext } from "@/lib/data/query";
import { listOptedInProjects } from "@/lib/data/network";
import { listStaffOrganisations } from "@/lib/data/workspace";

export default async function CreateGigPage({
  searchParams,
}: {
  searchParams: Promise<{ organisationId?: string }>;
}) {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/gigs/create");
  const { organisationId } = await searchParams;
  const [orgs, projects] = await Promise.all([
    listStaffOrganisations(session.userId),
    listOptedInProjects(session.userId),
  ]);
  return (
    <div className="mx-auto max-w-6xl space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title="Post a gig"
        body="Immediate work — date, shift, location, and pay first. Not a longer-term job listing."
      />
      <GigCreateForm
        organisations={orgs.data}
        defaultOrganisationId={organisationId}
        projects={projects.data}
        userId={session.userId}
      />
    </div>
  );
}
