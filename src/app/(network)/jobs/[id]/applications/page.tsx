import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/section";
import { ApplicantsHead, ApplicationsView, HiringPipeline } from "@/features/jobs/applications-view";
import { getJob, getOrganisationById } from "@/lib/data/network";
import { listJobApplications, userCanManageOrganisation } from "@/lib/data/workspace";
import { getAuthContext } from "@/lib/data/query";
import { QueryNotice } from "@/components/states/empty-state";
import { HIRING_PIPELINE_FEATURE } from "@/lib/domain/application-lifecycle";
import { openingPosterable } from "@/lib/domain/opening-facts";
import { isFeatureEnabled } from "@/lib/features/flags";
import { readListingPubliclyVisible } from "../listing-manage-data";

export const metadata: Metadata = { title: "Applicants" };

export default async function JobApplicationsPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getAuthContext();
  const { id } = await params;
  if (!session.userId) redirect(`/auth/sign-in?next=/jobs/${id}/applications`);
  const job = await getJob(id);
  if (job.meta.error) return <QueryNotice variant="page" configured={job.meta.configured} error={job.meta.error} />;
  if (!job.data) notFound();
  const [canManage, pipeline] = await Promise.all([
    userCanManageOrganisation(session.userId, job.data.organisationId),
    isFeatureEnabled(HIRING_PIPELINE_FEATURE),
  ]);
  if (!canManage) redirect(`/jobs/${id}`);

  if (!pipeline) {
    const applications = await listJobApplications(id);
    return (
      <div className="space-y-4 sm:space-y-5">
        <PageHeader
          eyebrow="IDENTITI"
          title="Applications"
          body={job.data.title}
        />
        {/* A failed read is reported, never shown as "No applications yet". */}
        {applications.meta.error ? (
          <QueryNotice
            variant="inline"
            configured={applications.meta.configured}
            error={applications.meta.error}
            title="Applications could not be loaded"
          />
        ) : (
          <ApplicationsView kind="job" applications={applications.data} jobId={id} />
        )}
      </div>
    );
  }

  const [applications, organisation, publiclyVisible] = await Promise.all([
    listJobApplications(id),
    getOrganisationById(job.data.organisationId),
    readListingPubliclyVisible("job", id),
  ]);
  const failed = Boolean(applications.meta.error);
  const hiddenFromPublic = publiclyVisible === false;
  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl">
      <ApplicantsHead
        kind="job"
        listingId={id}
        title={job.data.title}
        total={failed ? null : applications.data.length}
        closed={Boolean(job.data.closedAt)}
        posterable={openingPosterable(job.data, organisation.data?.name) && !hiddenFromPublic}
        hiddenFromPublic={hiddenFromPublic}
      />
      {failed ? (
        <QueryNotice
          variant="inline"
          configured={applications.meta.configured}
          error={applications.meta.error}
          title="Applicants could not be loaded"
        />
      ) : (
        <HiringPipeline kind="job" listingId={id} applications={applications.data} />
      )}
    </div>
  );
}
