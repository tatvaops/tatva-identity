import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { GigDetail } from "@/features/jobs/job-gig-detail";
import { alertEntryState } from "@/features/jobs/alerts/alert-entry";
import { getGig, getOrganisationById, getOrganisationsByIds, getProjectBySlug, listGigs } from "@/lib/data/network";
import { comparisonForListing, loadViewerOpening } from "@/lib/data/opening-context";
import { HIRING_PIPELINE_FEATURE } from "@/lib/domain/application-lifecycle";
import { alertDraftFromGig } from "@/lib/domain/opening-alerts";
import { getMyGigApplication, isSaved, userCanManageOrganisation } from "@/lib/data/workspace";
import { getAuthContext } from "@/lib/data/query";
import { isFeatureEnabled } from "@/lib/features/flags";
import { QueryNotice } from "@/components/states/empty-state";
import { missingRecordMetadata } from "@/lib/domain/seo";
import { openingMetadata } from "@/lib/seo/metadata";
import { readListingPubliclyVisible, readListingStageCounts } from "@/app/(network)/jobs/[id]/listing-manage-data";

type PageProps = { params: Promise<{ id: string }> };

/**
 * The server's clock for this request. Read once here and handed to the client
 * component, so "Posted ... ago" is worked out from the same instant on the
 * server and at hydration and the two cannot disagree.
 */
function requestClock(): number {
  return Date.now();
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const gig = await getGig(id);
  if (!gig.data) return missingRecordMetadata("Gig");
  return openingMetadata("gig", gig.data);
}

export default async function GigPage({ params }: PageProps) {
  const { id } = await params;
  const gig = await getGig(id);
  if (gig.meta.error) return <QueryNotice variant="page" configured={gig.meta.configured} error={gig.meta.error} />;
  if (!gig.data) {
    if (!gig.meta.configured) return <QueryNotice variant="page" configured={false} error={null} />;
    notFound();
  }
  const session = await getAuthContext();
  const renderedAt = requestClock();
  // A closed or full gig offers an alert for the next one like it. Null while alerts are off or not migrated.
  const alertDraft = gig.data.closedAt || gig.data.seats === 0 ? alertDraftFromGig(gig.data) : null;
  const [org, viewer, project, recent, canManage, alertOffer] = await Promise.all([
    getOrganisationById(gig.data.organisationId),
    loadViewerOpening(),
    gig.data.projectId ? getProjectBySlug(gig.data.projectId) : null,
    listGigs({}, { page: 1, pageSize: 4 }),
    userCanManageOrganisation(session.userId, gig.data.organisationId),
    alertDraft ? alertEntryState("gig", alertDraft, `/gigs/${gig.data.id}`) : null,
  ]);
  const otherGigs = recent.data.filter((row) => row.id !== gig.data!.id).slice(0, 3);
  const otherOrgs = await getOrganisationsByIds(otherGigs.map((row) => row.organisationId));
  const saved = session.userId ? await isSaved(session.userId, "gig", gig.data.id) : false;
  const applied = session.userId ? await getMyGigApplication(session.userId, gig.data.id) : null;
  // Only for the people who run this gig: live applicant counts for the manage panel, and whether
  // the public can open it at all (staff can still read a listing the platform took down).
  let pipeline = false;
  let publiclyVisible: boolean | null = null;
  if (canManage) {
    [pipeline, publiclyVisible] = await Promise.all([
      isFeatureEnabled(HIRING_PIPELINE_FEATURE),
      readListingPubliclyVisible("gig", gig.data.id),
    ]);
  }
  const counts = pipeline ? await readListingStageCounts("gig", gig.data.id) : null;
  return (
    <GigDetail
      gig={gig.data}
      organisation={org.data}
      comparison={comparisonForListing(viewer, { labels: gig.data.trade ? [gig.data.trade] : [], place: gig.data.siteName })}
      saved={saved}
      canManage={canManage}
      appliedStatus={applied?.status ?? null}
      project={project?.data ?? null}
      similar={otherGigs}
      organisations={Object.fromEntries(
        otherOrgs.map((row) => [row.id, { id: row.id, name: row.name, logoPath: row.logoPath }]),
      )}
      manage={pipeline ? { counts } : null}
      publiclyVisible={publiclyVisible}
      now={renderedAt}
      alertSuggestion={canManage ? null : alertOffer}
    />
  );
}
