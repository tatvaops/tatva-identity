import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, AdminPager, AdminSearch, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { AdminActionButton } from "@/features/admin/admin-action";
import {
  ADMIN_PAGE_SIZE,
  adminFilterHref,
  parseAdminCreateIntent,
  parseAdminPage,
  parseAdminQuery,
} from "@/features/admin/admin-list";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Badge } from "@/components/ui/badge";
import { AdminCreatePostForm } from "@/features/admin/admin-create-forms";
import { AdminStatusTabs } from "@/features/admin/admin-ops";
import { postKind } from "@/features/feed/post-kind";
import { adminHidePost, adminResolveReport, adminTakeDownReported } from "@/lib/admin/actions";
import { listAdminChoices, listAdminPosts, listAdminReports, loadAdminStats } from "@/lib/admin/data";
import { requireOperatorPage } from "@/lib/admin/access";
import { REPORT_TAKEDOWN_KINDS, reportStatusLabel, type ReportTarget } from "@/lib/domain/reports";

export const metadata: Metadata = { title: "Moderation" };

/**
 * What was reported: its label and kind, whether an operator already holds it, and where to open it. The Target
 * column shows it, and so does each card of the open queue on phones, where its links are 44px tap targets.
 */
function ReportTargetSummary({ target, kind }: Readonly<{ target: ReportTarget | null; kind: string }>) {
  return (
    <>
      <p className="text-sm font-medium">{target?.label ?? kind}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <span className="capitalize">{kind}</span>
        {target?.held ? <Badge variant="warning">Already held</Badge> : null}
        {target?.adminHref ? (
          <Link href={target.adminHref} className="inline-flex min-h-11 items-center text-primary hover:underline md:min-h-0">
            Console
          </Link>
        ) : null}
        {target?.href ? (
          <Link href={target.href} className="inline-flex min-h-11 items-center text-primary hover:underline md:min-h-0">
            Public
          </Link>
        ) : null}
      </p>
    </>
  );
}

/**
 * Keep a post's line breaks. The text is at most 24rem wide (max-w-sm sits here: a <td> ignores max-width), and three
 * lines of that hold at most about 220 characters, so a shorter post is shown whole. A longer post shows three lines
 * and opens in place, so it can be read whole on a phone too.
 */
function PostBody({ body }: Readonly<{ body: string }>) {
  if (body.split("\n").length <= 3 && body.length <= 220) {
    return <p className="max-w-sm break-words whitespace-pre-line">{body}</p>;
  }
  return (
    <details className="group max-w-sm">
      <summary className="cursor-pointer list-none rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        {/* Hidden from screen readers, so the summary is named only by its "Show" label and the post is read once, below. */}
        <span aria-hidden="true" className="line-clamp-3 break-words whitespace-pre-line group-open:hidden">
          {body}
        </span>
        <span className="inline-flex min-h-11 items-center text-xs font-medium text-ops-link hover:underline sm:min-h-0 sm:pt-1">
          <span className="group-open:hidden">Show the full post</span>
          <span className="hidden group-open:inline">Show less</span>
        </span>
      </summary>
      <p className="break-words whitespace-pre-line">{body}</p>
    </details>
  );
}

export default async function AdminModerationPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ q?: string; reportsPage?: string; postsPage?: string; reports?: string; create?: string }>;
}>) {
  await requireOperatorPage("/admin/moderation");
  const params = await searchParams;
  const query = parseAdminQuery(params.q);
  const reportsPage = parseAdminPage(params.reportsPage);
  const postsPage = parseAdminPage(params.postsPage);
  const reportFilter = params.reports === "all" ? "all" : "open";
  const [reports, posts, choices, stats] = await Promise.all([
    listAdminReports(reportsPage, reportFilter),
    listAdminPosts(query, postsPage),
    listAdminChoices(),
    loadAdminStats(),
  ]);
  const openCreate = parseAdminCreateIntent(params.create) || (posts.rows.length === 0 && !query);
  const keep = {
    q: query || undefined,
    reportsPage: params.reportsPage,
    postsPage: params.postsPage,
    reports: reportFilter === "all" ? "all" : undefined,
  };
  // The open queue is worked report by report, so on phones each one is a card with its actions in view.
  const stackReports = reportFilter === "open";
  return (
    <div>
      <AdminHeader
        title="Moderation"
        body="Publish a live feed post with an optional image, or hold a report and hide rows. Hidden posts remain visible to their author."
      />
      <AdminCreatePostForm people={choices.people} organisations={choices.organisations} defaultOpen={openCreate} />
      <h2 className="mb-3 text-lg font-semibold">Reports</h2>
      <AdminStatusTabs
        items={[
          {
            href: adminFilterHref("/admin/moderation", { ...keep, reports: undefined }),
            label: "Open",
            active: reportFilter === "open",
            count: stats?.openReports,
          },
          {
            href: adminFilterHref("/admin/moderation", { ...keep, reports: "all" }),
            label: "All",
            active: reportFilter === "all",
          },
        ]}
      />
      {reports.rows.length === 0 ? (
        <EmptyState
          title={reportFilter === "open" ? "No open reports" : "No reports"}
          body="People can report posts, passports and listings. Open reports stay here until an operator acts."
          action={
            reportFilter === "open" ? (
              <Link href="/admin/moderation?create=1#admin-create" className="text-sm font-medium text-ops-link hover:underline">
                Publish a feed post
              </Link>
            ) : (
              <Link href="/admin/moderation" className="text-sm font-medium text-ops-link hover:underline">
                Show open reports
              </Link>
            )
          }
        />
      ) : (
        <AdminTable
          caption="Reports"
          headers={["Reporter", "Target", "Reason", "Status", "When", "Actions"]}
          stackOnPhones={stackReports}
        >
          {reports.rows.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">
                {stackReports ? <span className="text-xs text-muted-foreground md:hidden">Reported by </span> : null}
                {row.reporter ? (
                  <Link href={`/admin/people/${row.reporter_id}`} className="hover:text-primary">
                    {row.reporter.full_name}
                  </Link>
                ) : (
                  "—"
                )}
                {stackReports ? (
                  // On phones the open queue is a list of cards (stackOnPhones): the Target, Reason and When columns
                  // are hidden there, so the card repeats them under the reporter, above the full-width actions.
                  <div className="mt-2 md:hidden">
                    <ReportTargetSummary target={row.target} kind={row.entity_kind} />
                    <p className="mt-1 text-sm break-words text-muted-foreground">Reason: {row.reason ?? "—"}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{adminDate(row.created_at)}</p>
                  </div>
                ) : null}
              </td>
              <td className="px-3 py-3">
                <ReportTargetSummary target={row.target} kind={row.entity_kind} />
              </td>
              <td className="px-3 py-3">{row.reason ?? "—"}</td>
              <td className="px-3 py-3">
                <Badge variant={row.status === "open" ? "warning" : "outline"}>{reportStatusLabel(row.status)}</Badge>
              </td>
              <td className="px-3 py-3 text-muted-foreground">{adminDate(row.created_at)}</td>
              <td className="px-3 py-3">
                {row.status === "open" ? (
                  // In a phone card the buttons line up with the text above them (the Actions column is right-aligned
                  // from md). Take down can be undone, so it is an outline button like Hide, not a red one.
                  <div className={`flex flex-wrap gap-1${stackReports ? " max-md:justify-start!" : ""}`}>
                    {REPORT_TAKEDOWN_KINDS.has(row.entity_kind) ? (
                      <AdminActionButton
                        label="Take down"
                        action={adminTakeDownReported.bind(null, row.id)}
                        confirm={`Take down this ${row.entity_kind} and close the report?`}
                        confirmBody={
                          row.entity_kind === "job" || row.entity_kind === "gig"
                            ? "The listing leaves every public page and stops taking applications until an operator restores it. The report is marked actioned. Both steps are audited; restore it from Jobs & gigs."
                            : "It is hidden from everyone except its owner and the report is marked actioned. Both steps are audited and can be undone from the record's admin page."
                        }
                        successMessage="Taken down and report closed"
                      />
                    ) : null}
                    <AdminActionButton
                      label="Actioned"
                      action={adminResolveReport.bind(null, row.id, "actioned")}
                      confirm="Mark this report actioned?"
                      confirmBody="This only closes the report. Take the action itself (hide the post, profile or organisation) separately first."
                      successMessage="Report marked actioned"
                    />
                    <AdminActionButton
                      label="Dismiss"
                      action={adminResolveReport.bind(null, row.id, "dismissed")}
                      confirm="Dismiss this report?"
                      confirmBody="The report is closed with no action and leaves the open queue."
                      successMessage="Report dismissed"
                    />
                  </div>
                ) : (
                  "—"
                )}
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
      <AdminPager
        page={reportsPage}
        total={reports.total}
        pageSize={ADMIN_PAGE_SIZE}
        href="/admin/moderation"
        params={keep}
        pageParam="reportsPage"
        label="Report pages"
      />
      <h2 className="mb-3 mt-8 text-lg font-semibold">Posts</h2>
      <AdminSearch
        action="/admin/moderation"
        defaultValue={query}
        placeholder="Words in the post"
        label="Search posts"
        hidden={{ reports: reportFilter === "all" ? "all" : undefined }}
      />
      {posts.rows.length === 0 ? (
        <EmptyState
          title={query ? "No posts matched" : "No posts"}
          body={query ? "Try different words from the post." : "Publish a post above, or hide a row once the feed has updates."}
          action={
            query ? (
              <Link
                href={adminFilterHref("/admin/moderation", {
                  reports: reportFilter === "all" ? "all" : undefined,
                })}
                className="text-sm font-medium text-ops-link hover:underline"
              >
                Clear search
              </Link>
            ) : (
              <Link href="/admin/moderation?create=1#admin-create" className="text-sm font-medium text-ops-link hover:underline">
                Publish a feed post
              </Link>
            )
          }
        />
      ) : (
        <AdminTable caption="Posts" headers={["Author", "Type", "Body", "State", "When", "Actions"]}>
          {posts.rows.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {row.author ? (
                    <Link href={`/admin/people/${row.author_profile_id}`} className="font-medium hover:text-primary">
                      {row.author.full_name}
                    </Link>
                  ) : row.organisation ? (
                    <Link href={`/admin/organisations/${row.author_organisation_id}`} className="font-medium hover:text-primary">
                      {row.organisation.name}
                    </Link>
                  ) : (
                    "—"
                  )}
                  <DemoBadge id={row.id} />
                </div>
              </td>
              {/* The feed chip's wording; a plain update has no chip, so it reads "Update". */}
              <td className="px-3 py-3">{postKind(row.post_type)?.label ?? "Update"}</td>
              <td className="px-3 py-3 text-muted-foreground">
                <PostBody body={row.body} />
              </td>
              <td className="px-3 py-3">{row.hidden_at ? <Badge variant="warning">Hidden</Badge> : "Visible"}</td>
              <td className="px-3 py-3 text-muted-foreground">{adminDate(row.created_at)}</td>
              <td className="px-3 py-3">
                <AdminActionButton
                  label={row.hidden_at ? "Unhide" : "Hide"}
                  action={adminHidePost.bind(null, row.id, !row.hidden_at)}
                  confirm={row.hidden_at ? "Return this post to the feed?" : "Hide this post from the feed?"}
                  confirmBody={
                    row.hidden_at
                      ? "The post becomes visible in the feed again."
                      : "The post leaves the public feed. Its author can still see it."
                  }
                  successMessage={row.hidden_at ? "Post visible again" : "Post hidden"}
                />
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
      <AdminPager
        page={postsPage}
        total={posts.total}
        pageSize={ADMIN_PAGE_SIZE}
        href="/admin/moderation"
        params={keep}
        pageParam="postsPage"
        label="Post pages"
      />
    </div>
  );
}
