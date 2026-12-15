import { redirect } from "next/navigation";
import { EmptyState } from "@/components/states/empty-state";
import { ApplicationsInbox } from "@/features/jobs/applications-inbox";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";
import { getAuthContext } from "@/lib/data/query";
import { getGig, getJob } from "@/lib/data/network";
import { listMyGigApplications, listMyJobApplications } from "@/lib/data/workspace";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default async function ApplicationsPage() {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/applications");
  const [jobs, gigs] = await Promise.all([
    listMyJobApplications(session.userId),
    listMyGigApplications(session.userId),
  ]);
  const rows = await Promise.all([
    ...jobs.data.map(async (application) => {
      const job = await getJob(application.entityId);
      return {
        id: application.id,
        kind: "job" as const,
        title: job.data?.title ?? "Job",
        href: `/jobs/${application.entityId}`,
        status: application.status,
        createdAt: application.createdAt,
      };
    }),
    ...gigs.data.map(async (application) => {
      const gig = await getGig(application.entityId);
      return {
        id: application.id,
        kind: "gig" as const,
        title: gig.data?.title ?? "Gig",
        href: `/gigs/${application.entityId}`,
        status: application.status,
        createdAt: application.createdAt,
      };
    }),
  ]);
  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div>
      <DirectoryMasthead
        micro="Applications"
        title="What you have sent"
        body="Jobs and gigs you applied to. Status comes from the live application record. IDENTITI does not record hiring."
      />
      {rows.length === 0 ? (
        <EmptyState
          title="No applications yet"
          body="Jobs and gigs you apply to land here with live status. IDENTITI does not record hiring."
          action={
            <Button asChild variant="outline">
              <Link href="/jobs">Browse jobs</Link>
            </Button>
          }
        />
      ) : (
        <ApplicationsInbox rows={rows} />
      )}
    </div>
  );
}
