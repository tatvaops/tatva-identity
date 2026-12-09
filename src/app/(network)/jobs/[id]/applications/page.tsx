import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/section";
import { ApplicationsView } from "@/features/jobs/applications-view";
import { getJob } from "@/lib/data/network";
import { listJobApplications, userCanManageOrganisation } from "@/lib/data/workspace";
import { getAuthContext } from "@/lib/data/query";
import { QueryNotice } from "@/components/states/empty-state";

export default async function JobApplicationsPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getAuthContext();
  const { id } = await params;
  if (!session.userId) redirect(`/auth/sign-in?next=/jobs/${id}/applications`);
  const job = await getJob(id);
  if (job.meta.error) return <QueryNotice configured={job.meta.configured} error={job.meta.error} />;
  if (!job.data) notFound();
  if (!(await userCanManageOrganisation(session.userId, job.data.organisationId))) redirect(`/jobs/${id}`);
  const applications = await listJobApplications(id);
  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title="Applications"
        body={job.data.title}
      />
      <ApplicationsView kind="job" applications={applications.data} jobId={id} />
    </div>
  );
}
