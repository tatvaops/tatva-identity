import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/section";
import { GigCreateForm } from "@/features/jobs/opportunity-forms";
import { getGig, listOptedInProjects } from "@/lib/data/network";
import { getAuthContext } from "@/lib/data/query";
import { listStaffOrganisations, userCanManageOrganisation } from "@/lib/data/workspace";

export default async function EditGigPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getAuthContext();
  if (!session.userId) redirect(`/auth/sign-in?next=/gigs/${id}/edit`);
  const gig = await getGig(id);
  if (!gig.data) notFound();
  const canManage = await userCanManageOrganisation(session.userId, gig.data.organisationId);
  if (!canManage) notFound();
  const [orgs, projects] = await Promise.all([
    listStaffOrganisations(session.userId),
    listOptedInProjects(session.userId),
  ]);
  return (
    <div className="mx-auto max-w-3xl space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title="Edit gig"
        body={gig.data.title}
      />
      <GigCreateForm
        organisations={orgs.data}
        defaultOrganisationId={gig.data.organisationId}
        projects={projects.data}
        gig={gig.data}
      />
    </div>
  );
}
