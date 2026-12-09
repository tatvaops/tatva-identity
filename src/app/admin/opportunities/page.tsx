import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, AdminPager, AdminSearch, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { AdminActionButton } from "@/features/admin/admin-action";
import {
  ADMIN_PAGE_SIZE,
  adminFilterHref,
  parseAdminCreateIntent,
  parseAdminListingState,
  parseAdminPage,
  parseAdminQuery,
} from "@/features/admin/admin-list";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Badge } from "@/components/ui/badge";
import { AdminCreateGigForm, AdminCreateJobForm } from "@/features/admin/admin-create-forms";
import { AdminStatusTabs } from "@/features/admin/admin-ops";
import { CopyJobLinkButton } from "@/features/admin/copy-job-link-button";
import { adminCloseGig, adminCloseJob, adminSetGigTakedown, adminSetJobTakedown } from "@/lib/admin/actions";
import { listAdminChoices, listAdminGigs, listAdminJobs } from "@/lib/admin/data";
import { requireOperatorPage } from "@/lib/admin/access";

export const metadata: Metadata = { title: "Jobs & gigs" };

export default async function AdminOpportunitiesPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ q?: string; jobsPage?: string; gigsPage?: string; create?: string; state?: string }>;
}>) {
  await requireOperatorPage("/admin/opportunities");
  const params = await searchParams;
  const query = parseAdminQuery(params.q);
  const jobsPage = parseAdminPage(params.jobsPage);
  const gigsPage = parseAdminPage(params.gigsPage);
  const state = parseAdminListingState(params.state);
  const [jobs, gigs, choices] = await Promise.all([
    listAdminJobs(query, jobsPage, state),
    listAdminGigs(query, gigsPage, state),
    listAdminChoices(),
  ]);
  const createJob = parseAdminCreateIntent(params.create, ["job", "1", "true", "yes"]);
  const createGig = parseAdminCreateIntent(params.create, ["gig"]);
  const openJob = createJob || (!createGig && jobs.rows.length === 0 && !query && state === "all");
  const openGig = createGig || (!createJob && gigs.rows.length === 0 && !query && state === "all");
  const stateParam = state === "all" ? undefined : state;
  const keep = {
    q: query || undefined,
    jobsPage: params.jobsPage,
    gigsPage: params.gigsPage,
    state: stateParam,
  };
  return (
    <div>
      <AdminHeader
        title="Jobs & gigs"
        body="Publish a live listing, copy a public Careers apply link for HR, close a listing to new applications, or take one down so it leaves every public page and its organisation cannot reopen it. This does not hire, quote, or staff a site."
      />
      <AdminCreateJobForm organisations={choices.organisations} defaultOpen={openJob} />
      <AdminCreateGigForm organisations={choices.organisations} projects={choices.projects} defaultOpen={openGig} />
      <AdminSearch
        action="/admin/opportunities"
        defaultValue={query}
        placeholder="Title, city, trade or site"
        label="Search jobs and gigs"
        hidden={{ state: stateParam }}
      />
      <AdminStatusTabs
        items={[
          {
            href: adminFilterHref("/admin/opportunities", { ...keep, state: undefined, jobsPage: undefined, gigsPage: undefined }),
            label: "All",
            active: state === "all",
          },
          {
            href: adminFilterHref("/admin/opportunities", { ...keep, state: "open", jobsPage: undefined, gigsPage: undefined }),
            label: "Open",
            active: state === "open",
          },
          {
            href: adminFilterHref("/admin/opportunities", { ...keep, state: "closed", jobsPage: undefined, gigsPage: undefined }),
            label: "Closed",
            active: state === "closed",
          },
          {
            href: adminFilterHref("/admin/opportunities", {
              ...keep,
              state: "taken_down",
              jobsPage: undefined,
              gigsPage: undefined,
            }),
            label: "Taken down",
            active: state === "taken_down",
          },
        ]}
      />
      <h2 className="mb-3 text-lg font-semibold">Jobs</h2>
      {jobs.rows.length === 0 ? (
        <EmptyState
          title={query || state !== "all" ? "No jobs matched" : "No jobs"}
          body={
            query || state !== "all"
              ? "Try a different title, city or listing state."
              : "Publish a job above. Open listings appear on the public jobs directory."
          }
          action={
            query || state !== "all" ? (
              <Link href="/admin/opportunities" className="text-sm font-medium text-[#2437d4] hover:underline">
                Clear filters
              </Link>
            ) : (
              <Link href="/admin/opportunities?create=job#admin-create" className="text-sm font-medium text-[#2437d4] hover:underline">
                Publish a job
              </Link>
            )
          }
        />
      ) : (
        <AdminTable caption="Jobs" headers={["Job", "Organisation", "City", "Type", "State", "Created", "Actions"]}>
          {jobs.rows.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link href={`/jobs/${row.id}`} className="font-medium hover:text-primary">
                    {row.title}
                  </Link>
                  <DemoBadge id={row.id} />
                </div>
              </td>
              <td className="px-3 py-3 text-muted-foreground">
                {row.organisation ? (
                  <Link href={`/admin/organisations/${row.organisation.id}`} className="hover:text-primary">
                    {row.organisation.name}
                  </Link>
                ) : (
                  "—"
                )}
              </td>
              <td className="px-3 py-3 text-muted-foreground">{row.city ?? "—"}</td>
              <td className="px-3 py-3">{row.employment_type}</td>
              <td className="px-3 py-3">
                {row.admin_hidden ? (
                  <Badge variant="danger">Taken down</Badge>
                ) : row.closed_at ? (
                  <Badge variant="warning">Closed</Badge>
                ) : (
                  <Badge variant="success">Open</Badge>
                )}
              </td>
              <td className="px-3 py-3 text-muted-foreground">{adminDate(row.created_at)}</td>
              <td className="px-3 py-3">
                <div className="flex flex-wrap items-start gap-1">
                  <AdminActionButton
                    label={row.admin_hidden ? "Restore" : "Take down"}
                    variant={row.admin_hidden ? "outline" : "destructive"}
                    action={adminSetJobTakedown.bind(null, row.id, !row.admin_hidden)}
                    confirm={row.admin_hidden ? `Restore "${row.title}"?` : `Take down "${row.title}"?`}
                    confirmBody={
                      row.admin_hidden
                        ? "The listing becomes visible again but stays closed to applications until someone reopens it."
                        : "The listing leaves every public page and stops taking applications. Only an operator can restore it. Applications already received are kept."
                    }
                    evidenceLabel={row.admin_hidden ? "Why it is being restored" : "Why it is being taken down"}
                    successMessage={row.admin_hidden ? "Job restored" : "Job taken down"}
                  />
                  <AdminActionButton
                    label={row.closed_at ? "Reopen" : "Close"}
                    variant={row.closed_at ? "outline" : "destructive"}
                    disabled={row.admin_hidden}
                    action={adminCloseJob.bind(null, row.id, !row.closed_at)}
                    confirm={row.closed_at ? `Reopen "${row.title}"?` : `Close "${row.title}"?`}
                    confirmBody={
                      row.closed_at
                        ? "The listing is marked open again."
                        : "The listing is marked closed. Applications already received are not deleted."
                    }
                    successMessage={row.closed_at ? "Job reopened" : "Job closed"}
                  />
                  <CopyJobLinkButton jobId={row.id} />
                </div>
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
      <AdminPager
        page={jobsPage}
        total={jobs.total}
        pageSize={ADMIN_PAGE_SIZE}
        href="/admin/opportunities"
        params={keep}
        pageParam="jobsPage"
        label="Job pages"
      />
      <h2 className="mb-3 mt-8 text-lg font-semibold">Gigs</h2>
      {gigs.rows.length === 0 ? (
        <EmptyState
          title={query || state !== "all" ? "No gigs matched" : "No gigs"}
          body={
            query || state !== "all"
              ? "Try a different title, trade, site or listing state."
              : "Publish a gig above. Open listings appear on the public gigs directory."
          }
          action={
            query || state !== "all" ? (
              <Link href="/admin/opportunities" className="text-sm font-medium text-[#2437d4] hover:underline">
                Clear filters
              </Link>
            ) : (
              <Link href="/admin/opportunities?create=gig#admin-create" className="text-sm font-medium text-[#2437d4] hover:underline">
                Publish a gig
              </Link>
            )
          }
        />
      ) : (
        <AdminTable caption="Gigs" headers={["Gig", "Organisation", "Trade", "Site", "State", "Created", "Actions"]}>
          {gigs.rows.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link href={`/gigs/${row.id}`} className="font-medium hover:text-primary">
                    {row.title}
                  </Link>
                  <DemoBadge id={row.id} />
                </div>
              </td>
              <td className="px-3 py-3 text-muted-foreground">
                {row.organisation ? (
                  <Link href={`/admin/organisations/${row.organisation.id}`} className="hover:text-primary">
                    {row.organisation.name}
                  </Link>
                ) : (
                  "—"
                )}
              </td>
              <td className="px-3 py-3">{row.trade}</td>
              <td className="px-3 py-3 text-muted-foreground">{row.site_name ?? "—"}</td>
              <td className="px-3 py-3">
                {row.admin_hidden ? (
                  <Badge variant="danger">Taken down</Badge>
                ) : row.closed_at ? (
                  <Badge variant="warning">Closed</Badge>
                ) : (
                  <Badge variant="success">Open</Badge>
                )}
              </td>
              <td className="px-3 py-3 text-muted-foreground">{adminDate(row.created_at)}</td>
              <td className="px-3 py-3">
                <div className="flex flex-wrap items-start gap-1">
                  <AdminActionButton
                    label={row.admin_hidden ? "Restore" : "Take down"}
                    variant={row.admin_hidden ? "outline" : "destructive"}
                    action={adminSetGigTakedown.bind(null, row.id, !row.admin_hidden)}
                    confirm={row.admin_hidden ? `Restore "${row.title}"?` : `Take down "${row.title}"?`}
                    confirmBody={
                      row.admin_hidden
                        ? "The gig becomes visible again but stays closed to applications until someone reopens it."
                        : "The gig leaves every public page and stops taking applications. Only an operator can restore it. Applications already received are kept."
                    }
                    evidenceLabel={row.admin_hidden ? "Why it is being restored" : "Why it is being taken down"}
                    successMessage={row.admin_hidden ? "Gig restored" : "Gig taken down"}
                  />
                  <AdminActionButton
                    label={row.closed_at ? "Reopen" : "Close"}
                    variant={row.closed_at ? "outline" : "destructive"}
                    disabled={row.admin_hidden}
                    action={adminCloseGig.bind(null, row.id, !row.closed_at)}
                    confirm={row.closed_at ? `Reopen "${row.title}"?` : `Close "${row.title}"?`}
                    confirmBody={
                      row.closed_at
                        ? "The listing is marked open again."
                        : "The listing is marked closed. Applications already received are not deleted."
                    }
                    successMessage={row.closed_at ? "Gig reopened" : "Gig closed"}
                  />
                </div>
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
      <AdminPager
        page={gigsPage}
        total={gigs.total}
        pageSize={ADMIN_PAGE_SIZE}
        href="/admin/opportunities"
        params={keep}
        pageParam="gigsPage"
        label="Gig pages"
      />
    </div>
  );
}
