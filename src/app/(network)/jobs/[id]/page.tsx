import { JsonLd, jobPostingJsonLd } from "@/lib/seo/json-ld";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { JobDetail } from "@/features/jobs/job-gig-detail";
import { alertEntryState } from "@/features/jobs/alerts/alert-entry";
import { getJob, getOrganisationById, getOrganisationsByIds, listJobs } from "@/lib/data/network";
import { comparisonForListing, loadViewerOpening } from "@/lib/data/opening-context";
import { orderBySharedLabels } from "@/lib/domain/opening-fit";
import { alertDraftFromJob } from "@/lib/domain/opening-alerts";
import { HIRING_PIPELINE_FEATURE } from "@/lib/domain/application-lifecycle";
import { getMyJobApplication, isSaved, userCanManageOrganisation } from "@/lib/data/workspace";
import { getAuthContext } from "@/lib/data/query";
import { isFeatureEnabled } from "@/lib/features/flags";
import { QueryNotice } from "@/components/states/empty-state";
import { missingRecordMetadata } from "@/lib/domain/seo";
import { openingMetadata } from "@/lib/seo/metadata";
import { readListingPubliclyVisible, readListingStageCounts } from "./listing-manage-data";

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
  const job = await getJob(id);
  if (!job.data) return missingRecordMetadata("Job");
  return openingMetadata("job", job.data);
}

export default async function JobPage({ params }: PageProps) {
  const { id } = await params;
  const job = await getJob(id);
  if (job.meta.error) return <QueryNotice variant="page" configured={job.meta.configured} error={job.meta.error} />;
  if (!job.data) {
    if (!job.meta.configured) return <QueryNotice variant="page" configured={false} error={null} />;
    notFound();
  }
  const session = await getAuthContext();
  const renderedAt = requestClock();
  // A closed role offers an alert for the next one like it. Null while alerts are off or not migrated.
  const alertDraft = job.data.closedAt ? alertDraftFromJob(job.data) : null;
  const [org, similar, viewer, canManage, alertOffer] = await Promise.all([
    getOrganisationById(job.data.organisationId),
    listJobs(),
    loadViewerOpening(),
    userCanManageOrganisation(session.userId, job.data.organisationId),
    alertDraft ? alertEntryState("job", alertDraft, `/jobs/${job.data.id}`) : null,
  ]);
  const saved = session.userId ? await isSaved(session.userId, "job", job.data.id) : false;
  const applied = session.userId ? await getMyJobApplication(session.userId, job.data.id) : null;
  // Only for the people who run this job: live applicant counts for the manage panel, and whether
  // the public can open it at all (staff can still read a listing the platform took down).
  let pipeline = false;
  let publiclyVisible: boolean | null = null;
  if (canManage) {
    [pipeline, publiclyVisible] = await Promise.all([
      isFeatureEnabled(HIRING_PIPELINE_FEATURE),
      readListingPubliclyVisible("job", job.data.id),
    ]);
  }
  const counts = pipeline ? await readListingStageCounts("job", job.data.id) : null;
  const related = orderBySharedLabels(
    similar.data.filter((row) => row.id !== job.data!.id),
    job.data.skills,
    (row) => row.skills,
  );
  const relatedJobs = related.items.slice(0, 3);
  const relatedOrgs = await getOrganisationsByIds(relatedJobs.map((row) => row.organisationId));
  return (
    <>
      <JsonLd data={jobPostingJsonLd(job.data, org.data)} />
    <JobDetail
      job={job.data}
      organisation={org.data}
      similar={relatedJobs}
      organisationNames={Object.fromEntries(relatedOrgs.map((row) => [row.id, row.name]))}
      organisations={Object.fromEntries(
        relatedOrgs.map((row) => [row.id, { id: row.id, name: row.name, logoPath: row.logoPath }]),
      )}
      similarSharesSkills={related.anyShared}
      comparison={comparisonForListing(viewer, { labels: job.data.skills, place: job.data.city })}
      passportSkills={viewer.hasProfile && viewer.skillsKnown ? viewer.skills : []}
      saved={saved}
      canManage={canManage}
      appliedStatus={applied?.status ?? null}
      manage={pipeline ? { counts } : null}
      publiclyVisible={publiclyVisible}
      now={renderedAt}
      alertSuggestion={canManage ? null : alertOffer}
    />
    </>
  );
}
