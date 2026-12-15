import Link from "next/link";
import { redirect } from "next/navigation";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { listMyReports } from "@/lib/data/member-reports";
import { getAuthContext, hardDirectoryError } from "@/lib/data/query";
import { postedAgo } from "@/lib/domain/posted-ago";
import { reportStatusLabel, reportTarget } from "@/lib/domain/reports";

export default async function MyReportsPage() {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/reports");
  const reports = await listMyReports();
  const error = hardDirectoryError(reports.meta, reports.data.length);
  return (
    <div>
      <DirectoryMasthead
        micro="Reports"
        title="What you sent to operators"
        body="A report stays open until an operator actions or dismisses it. You only see your own."
      />
      {error ? <QueryNotice configured={reports.meta.configured} error={error} /> : null}
      {!error && reports.data.length === 0 ? (
        <EmptyState
          title="No reports filed"
          body="Report a role, gig, post, person, organisation or project from its page when something is wrong."
        />
      ) : null}
      {reports.data.length > 0 ? (
        <ul className="divide-y divide-border overflow-hidden rounded-[20px] border border-border bg-white">
          {reports.data.map((report) => {
            const target = reportTarget(report.entityKind, { id: report.entityId });
            const when = postedAgo(report.createdAt);
            return (
              <li key={report.id} className="px-4 py-4 sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">{target.label}</p>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    {reportStatusLabel(report.status)}
                  </p>
                </div>
                <p className="mt-1 text-sm leading-6 text-text-secondary">{report.reason}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {when ? `Filed ${when}` : "Filed"}
                  {target.href ? (
                    <>
                      {" · "}
                      <Link href={target.href} className="font-medium text-brand underline-offset-4 hover:underline">
                        Open the page
                      </Link>
                    </>
                  ) : null}
                </p>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
