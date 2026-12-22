import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/section";
import { ApplicantsHead, ApplicationsView, HiringPipeline } from "@/features/jobs/applications-view";
import { getGig, getOrganisationById } from "@/lib/data/network";
import { listGigApplications, userCanManageOrganisation } from "@/lib/data/workspace";
import { getAuthContext } from "@/lib/data/query";
import { QueryNotice } from "@/components/states/empty-state";
import { HIRING_PIPELINE_FEATURE } from "@/lib/domain/application-lifecycle";
import { openingPosterable } from "@/lib/domain/opening-facts";
import { isFeatureEnabled } from "@/lib/features/flags";
import { readListingPubliclyVisible } from "@/app/(network)/jobs/[id]/listing-manage-data";

export const metadata: Metadata = { title: "Applicants" };

export default async function GigApplicationsPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getAuthContext();
  const { id } = await params;
  if (!session.userId) redirect(`/auth/sign-in?next=/gigs/${id}/applications`);
  const gig = await getGig(id);
  if (gig.meta.error) return <QueryNotice variant="page" configured={gig.meta.configured} error={gig.meta.error} />;
  if (!gig.data) notFound();
  const [canManage, pipeline] = await Promise.all([
    userCanManageOrganisation(session.userId, gig.data.organisationId),
    isFeatureEnabled(HIRING_PIPELINE_FEATURE),
  ]);
  if (!canManage) redirect(`/gigs/${id}`);

  if (!pipeline) {
    const applications = await listGigApplications(id);
    return (
      <div className="space-y-4 sm:space-y-5">
        <PageHeader
          eyebrow="IDENTITI"
          title="Applications"
          body={gig.data.title}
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
          <ApplicationsView kind="gig" applications={applications.data} gigId={id} />
        )}
      </div>
    );
  }

  const [applications, organisation, publiclyVisible] = await Promise.all([
    listGigApplications(id),
    getOrganisationById(gig.data.organisationId),
    readListingPubliclyVisible("gig", id),
  ]);
  const failed = Boolean(applications.meta.error);
  const hiddenFromPublic = publiclyVisible === false;
  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl">
      <ApplicantsHead
        kind="gig"
        listingId={id}
        title={gig.data.title}
        total={failed ? null : applications.data.length}
        closed={Boolean(gig.data.closedAt)}
        posterable={openingPosterable(gig.data, organisation.data?.name) && !hiddenFromPublic}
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
        <HiringPipeline kind="gig" listingId={id} applications={applications.data} />
      )}
    </div>
  );
}
