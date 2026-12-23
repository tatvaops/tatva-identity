import type { Metadata } from "next";
import { AdminHeader, AdminPager, AdminSearch } from "@/features/admin/admin-chrome";
import { ADMIN_PAGE_SIZE, adminFilterHref, parseAdminPage, parseAdminQuery } from "@/features/admin/admin-list";
import { AdminStatusTabs } from "@/features/admin/admin-ops";
import { SiteJournalsTable } from "@/features/admin/site-journals-table";
import { ErrorState } from "@/components/states/empty-state";
import { loadAdminSiteJournals, loadAdminStats } from "@/lib/admin/data";
import { JOURNAL_STATUSES, journalStatusLabel, type JournalStatus } from "@/lib/domain/site-journal";
import { requireOperatorPage } from "@/lib/admin/access";

export const metadata: Metadata = { title: "Site journals" };

/** "to_publish" is drafts plus pending reviews: the rows the Overview and the nav badge count. */
type JournalFilter = JournalStatus | "to_publish";

function parseStatus(raw: string | undefined): JournalFilter | undefined {
  if (raw === "to_publish") return "to_publish";
  return JOURNAL_STATUSES.find((status) => status === raw);
}

export default async function AdminSiteJournalsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}>) {
  await requireOperatorPage("/admin/site-journals");
  const params = await searchParams;
  const status = parseStatus(params.status);
  const query = parseAdminQuery(params.q);
  const page = parseAdminPage(params.page);
  const [{ rows, total, error }, stats] = await Promise.all([
    loadAdminSiteJournals({ status, q: query, page }),
    loadAdminStats(),
  ]);
  const keep = { q: query || undefined, status };
  return (
    <div>
      <AdminHeader
        title="Site journals"
        body="Review draft and pending diaries, then publish them."
      />
      <AdminStatusTabs
        items={[
          {
            href: adminFilterHref("/admin/site-journals", { ...keep, status: undefined }),
            label: "All",
            active: status === undefined,
          },
          {
            href: adminFilterHref("/admin/site-journals", { ...keep, status: "to_publish" }),
            label: "To publish",
            active: status === "to_publish",
            count: stats?.pendingSiteJournals,
          },
          ...JOURNAL_STATUSES.map((value) => ({
            href: adminFilterHref("/admin/site-journals", { ...keep, status: value }),
            label: journalStatusLabel(value),
            active: status === value,
          })),
        ]}
      />
      <AdminSearch
        action="/admin/site-journals"
        defaultValue={query}
        placeholder="Title or city"
        label="Search site journals"
        hidden={{ status }}
      />
      {error ? (
        <ErrorState title="Site journals could not be loaded" />
      ) : (
        <>
          <SiteJournalsTable rows={rows} filtered={Boolean(query || status)} />
          <AdminPager
            page={page}
            total={total}
            pageSize={ADMIN_PAGE_SIZE}
            href="/admin/site-journals"
            query={query}
            params={{ status }}
            label="Site journal pages"
          />
        </>
      )}
    </div>
  );
}
