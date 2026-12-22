import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/section";
import { JobCreateForm } from "@/features/jobs/opportunity-forms";
import { getJob } from "@/lib/data/network";
import { getAuthContext } from "@/lib/data/query";
import { listStaffOrganisations, userCanManageOrganisation } from "@/lib/data/workspace";

export default async function EditJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getAuthContext();
  if (!session.userId) redirect(`/auth/sign-in?next=/jobs/${id}/edit`);
  const job = await getJob(id);
  if (!job.data) notFound();
  const canManage = await userCanManageOrganisation(session.userId, job.data.organisationId);
  if (!canManage) notFound();
  const orgs = await listStaffOrganisations(session.userId);
  return (
    <div className="mx-auto max-w-6xl space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title="Edit job"
        body={job.data.title}
      />
      <JobCreateForm
        organisations={orgs.data}
        defaultOrganisationId={job.data.organisationId}
        job={job.data}
        userId={session.userId}
      />
    </div>
  );
}
