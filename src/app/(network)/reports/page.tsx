import Link from "next/link";
import { ArrowUpRight, Briefcase, Building2, Flag, FolderKanban, Hammer, MessageSquareText, UserRound, type LucideIcon } from "lucide-react";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { Count, FOCUS_RING, SURFACE, SignInGate, UtilityHead, plural } from "@/features/search/utility-kit";
import { listMyReports } from "@/lib/data/member-reports";
import { getAuthContext, hardDirectoryError } from "@/lib/data/query";
import { postedAgo } from "@/lib/domain/posted-ago";
import { reportStatusLabel, reportTarget } from "@/lib/domain/reports";
import { OPERATOR_NAME } from "@/lib/trust/content";
import { cn } from "@/lib/utils";

const KIND: Record<string, { label: string; icon: LucideIcon }> = {
  post: { label: "Post", icon: MessageSquareText },
  profile: { label: "Person", icon: UserRound },
  organisation: { label: "Organisation", icon: Building2 },
  job: { label: "Job", icon: Briefcase },
  gig: { label: "Gig", icon: Hammer },
  project: { label: "Project", icon: FolderKanban },
};

function lower(text: string) {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** The two ways a report closes, in the words of its status chip ("Action taken", "Closed, no action"). */
const STAYS_OPEN = `A report stays open until ${OPERATOR_NAME} acts on it or closes it with no action.`;

export default async function MyReportsPage() {
  const session = await getAuthContext();
  if (!session.userId) {
    return (
      <SignInGate
        eyebrow="Reports"
        title="Reports you filed"
        body={`When you report a role, post, person or organisation, this page shows what ${OPERATOR_NAME} did with it.`}
        next="/reports"
        icon={Flag}
        points={[
          "Every report you sent, with the reason you gave",
          "Whether it is open, acted on or closed",
          "Only your own reports: nobody else can see them here",
        ]}
        browse={{ href: "/trust", label: "How trust works" }}
      />
    );
  }
  const reports = await listMyReports();
  const error = hardDirectoryError(reports.meta, reports.data.length);
  const total = reports.data.length;
  const open = reports.data.filter((report) => report.status !== "actioned" && report.status !== "dismissed").length;
  return (
    <div className="w-full min-w-0 max-w-3xl">
      <UtilityHead
        title="Reports you filed"
        body={
          total === 0 ? (
            `${STAYS_OPEN} You only see your own.`
          ) : (
            <>
              <Count value={open} /> open of <Count value={total} /> {plural(total, "report")}. {STAYS_OPEN} You only see your
              own.
            </>
          )
        }
      />
      <QueryNotice configured={reports.meta.configured} error={error} />
      {!error && reports.meta.configured && total === 0 ? (
        <EmptyState
          title="No reports filed"
          body="You have not reported anything from this account. Use Report on a role, gig, post, person, organisation or project when something is wrong."
          action={
            <Link
              href="/trust"
              className={cn("inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0", FOCUS_RING)}
            >
              How reports are handled
            </Link>
          }
        />
      ) : null}
      {total > 0 ? (
        <ul aria-label="Your reports" className={cn(SURFACE, "divide-y divide-border/70 overflow-hidden")}>
          {reports.data.map((report) => {
            const target = reportTarget(report.entityKind, { id: report.entityId });
            const kind = KIND[report.entityKind] ?? { label: "Record", icon: Flag };
            const Icon = kind.icon;
            const filed = postedAgo(report.createdAt);
            const reviewed = report.reviewedAt ? postedAgo(report.reviewedAt) : null;
            const status = reportStatusLabel(report.status);
            return (
              <li key={report.id} className="flex min-w-0 items-start gap-3 px-3.5 py-3.5 sm:gap-3.5 sm:px-5 sm:py-4">
                <span
                  className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-surface-muted/70 text-muted-foreground"
                  aria-hidden
                >
                  <Icon className="size-[18px]" strokeWidth={1.75} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <h2 className="min-w-0 text-[15px] font-semibold leading-snug tracking-[-0.01em] text-foreground">
                      Report on a {lower(kind.label)}
                    </h2>
                    <Badge variant={report.status === "actioned" ? "success" : report.status === "dismissed" ? "muted" : "outline"}>
                      {status}
                    </Badge>
                  </div>
                  <p className="mt-1 break-words text-sm leading-6 text-text-secondary">
                    <span className="sr-only">Your reason: </span>“{report.reason}”
                  </p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13px] tabular-nums text-muted-foreground">
                    <span>{filed ? `Filed ${lower(filed)}` : "Filed"}</span>
                    {reviewed ? <span>Reviewed {lower(reviewed)}</span> : null}
                    {target.href ? (
                      <Link
                        href={target.href}
                        className={cn(
                          "inline-flex min-h-11 items-center gap-0.5 rounded-sm font-medium text-brand underline-offset-4 hover:underline sm:min-h-0",
                          FOCUS_RING,
                        )}
                      >
                        Open the {lower(kind.label)}
                        <ArrowUpRight className="size-3.5" aria-hidden />
                      </Link>
                    ) : null}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
