import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/section";
import { GigCreateForm } from "@/features/jobs/opportunity-forms";
import { getGig, getProjectBySlug, listOptedInProjects } from "@/lib/data/network";
import { getAuthContext } from "@/lib/data/query";
import { listStaffOrganisations, userCanManageOrganisation } from "@/lib/data/workspace";
import type { NetworkProject } from "@/lib/types/identity";

export default async function EditGigPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getAuthContext();
  if (!session.userId) redirect(`/auth/sign-in?next=/gigs/${id}/edit`);
  const gig = await getGig(id);
  if (!gig.data) notFound();
  const canManage = await userCanManageOrganisation(session.userId, gig.data.organisationId);
  if (!canManage) notFound();
  const linkedProjectId = gig.data.projectId;
  const [orgs, opted, linked] = await Promise.all([
    listStaffOrganisations(session.userId),
    listOptedInProjects(session.userId),
    linkedProjectId ? getProjectBySlug(linkedProjectId) : null,
  ]);
  // The project the gig is linked to is offered by name even when it is not one of
  // the editor's own; if it cannot be read, the form still keeps the link.
  const projects: NetworkProject[] =
    linked?.data && !opted.data.some((project) => project.id === linked.data?.id) ? [linked.data, ...opted.data] : opted.data;
  return (
    <div className="mx-auto max-w-6xl space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title="Edit gig"
        body={gig.data.title}
      />
      <GigCreateForm
        organisations={orgs.data}
        defaultOrganisationId={gig.data.organisationId}
        projects={projects}
        gig={gig.data}
        userId={session.userId}
      />
    </div>
  );
}
