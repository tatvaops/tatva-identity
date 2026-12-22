import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/section";
import { JobCreateForm } from "@/features/jobs/opportunity-forms";
import { getAuthContext } from "@/lib/data/query";
import { listStaffOrganisations } from "@/lib/data/workspace";

export default async function CreateJobPage({
  searchParams,
}: {
  searchParams: Promise<{ organisationId?: string }>;
}) {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/jobs/create");
  const { organisationId } = await searchParams;
  const orgs = await listStaffOrganisations(session.userId);
  return (
    <div className="mx-auto max-w-6xl space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title="Post a job"
        body="Publishes an open role from an organisation you staff. Applicants apply with their IDENTITI passport."
      />
      <JobCreateForm organisations={orgs.data} defaultOrganisationId={organisationId} userId={session.userId} />
    </div>
  );
}
