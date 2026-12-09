import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/section";
import { ApplicationsView } from "@/features/jobs/applications-view";
import { getGig } from "@/lib/data/network";
import { listGigApplications, userCanManageOrganisation } from "@/lib/data/workspace";
import { getAuthContext } from "@/lib/data/query";
import { QueryNotice } from "@/components/states/empty-state";

export default async function GigApplicationsPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getAuthContext();
  const { id } = await params;
  if (!session.userId) redirect(`/auth/sign-in?next=/gigs/${id}/applications`);
  const gig = await getGig(id);
  if (gig.meta.error) return <QueryNotice configured={gig.meta.configured} error={gig.meta.error} />;
  if (!gig.data) notFound();
  if (!(await userCanManageOrganisation(session.userId, gig.data.organisationId))) redirect(`/gigs/${id}`);
  const applications = await listGigApplications(id);
  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title="Applications"
        body={gig.data.title}
      />
      <ApplicationsView kind="gig" applications={applications.data} gigId={id} />
    </div>
  );
}
