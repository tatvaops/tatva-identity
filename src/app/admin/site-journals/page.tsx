import type { Metadata } from "next";
import { AdminHeader, AdminPager, AdminSearch } from "@/features/admin/admin-chrome";
import { ADMIN_PAGE_SIZE, parseAdminPage, parseAdminQuery } from "@/features/admin/admin-list";
import { AdminStatusTabs } from "@/features/admin/admin-ops";
import { SiteJournalsTable } from "@/features/admin/site-journals-table";
import { ErrorState } from "@/components/states/empty-state";
import { loadAdminSiteJournals, loadAdminStats } from "@/lib/admin/data";
import { JOURNAL_STATUSES, type JournalStatus } from "@/lib/domain/site-journal";
import { requireOperatorPage } from "@/lib/admin/access";

export const metadata: Metadata = { title: "Site journals" };

function parseStatus(raw: string | undefined): JournalStatus | undefined {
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
  return (
    <div>
      <AdminHeader
        title="Site journals"
        body="Review draft and pending diaries, then publish. This does not write Vertex site operations."
      />
      <AdminStatusTabs
        items={([undefined, ...JOURNAL_STATUSES] as const).map((value) => {
          const search = new URLSearchParams();
          if (value) search.set("status", value);
          if (query) search.set("q", query);
          const qs = search.toString();
          const href = qs ? `/admin/site-journals?${qs}` : "/admin/site-journals";
          const label = value ? value.replaceAll("_", " ") : "All";
          return {
            href,
            label,
            active: status === value,
            count:
              !value && stats
                ? stats.pendingSiteJournals
                : value === "pending_review"
                  ? stats?.pendingSiteJournals
                  : undefined,
          };
        })}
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
