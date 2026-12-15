import { JsonLd, jobPostingJsonLd } from "@/lib/seo/json-ld";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { JobDetail } from "@/features/jobs/job-gig-detail";
import { getJob, getOrganisationById, getOrganisationsByIds, listJobs } from "@/lib/data/network";
import { comparisonForListing, loadViewerOpening } from "@/lib/data/opening-context";
import { orderBySharedLabels } from "@/lib/domain/opening-fit";
import { getMyJobApplication, isSaved, userCanManageOrganisation } from "@/lib/data/workspace";
import { getAuthContext } from "@/lib/data/query";
import { QueryNotice } from "@/components/states/empty-state";
import { missingRecordMetadata } from "@/lib/domain/seo";
import { openingMetadata } from "@/lib/seo/metadata";

type PageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const job = await getJob(id);
  if (!job.data) return missingRecordMetadata("Job");
  return openingMetadata("job", job.data);
}

export default async function JobPage({ params }: PageProps) {
  const { id } = await params;
  const job = await getJob(id);
  if (job.meta.error) return <QueryNotice configured={job.meta.configured} error={job.meta.error} />;
  if (!job.data) {
    if (!job.meta.configured) return <QueryNotice configured={false} error={null} />;
    notFound();
  }
  const session = await getAuthContext();
  const [org, similar, viewer] = await Promise.all([
    getOrganisationById(job.data.organisationId),
    listJobs(),
    loadViewerOpening(),
  ]);
  const saved = session.userId ? await isSaved(session.userId, "job", job.data.id) : false;
  const applied = session.userId ? await getMyJobApplication(session.userId, job.data.id) : null;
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
      similarSharesSkills={related.anyShared}
      comparison={comparisonForListing(viewer, { labels: job.data.skills, place: job.data.city })}
      passportSkills={viewer.hasProfile && viewer.skillsKnown ? viewer.skills : []}
      saved={saved}
      canManage={await userCanManageOrganisation(session.userId, job.data.organisationId)}
      appliedStatus={applied?.status ?? null}
    />
    </>
  );
}
