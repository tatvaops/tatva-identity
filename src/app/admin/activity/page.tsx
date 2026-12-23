import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, AdminSearch, AdminStat, AdminTable } from "@/features/admin/admin-chrome";
import { parseAdminQuery } from "@/features/admin/admin-list";
import { EmptyState } from "@/components/states/empty-state";
import { adminActivityLabel } from "@/lib/admin/activity-labels";
import { countAdminViews, listAdminEvents } from "@/lib/admin/data";
import { requireOperatorPage } from "@/lib/admin/access";

export const metadata: Metadata = { title: "Activity" };

export default async function AdminActivityPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ q?: string }>;
}>) {
  await requireOperatorPage("/admin/activity");
  const params = await searchParams;
  const query = parseAdminQuery(params.q).toLowerCase();
  const [events, views] = await Promise.all([listAdminEvents(), countAdminViews()]);
  const rows = query
    ? events.rows.filter((row) => {
        const label = adminActivityLabel(row.name).toLowerCase();
        return row.name.toLowerCase().includes(query) || label.includes(query);
      })
    : events.rows;
  const partial = events.total > events.counted;
  return (
    <div>
      <AdminHeader
        title="Activity"
        body="Product events from the last 7 days, recorded as people use the network."
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <AdminStat label="Profile views" value={views.profileViews} />
        <AdminStat label="Organisation views" value={views.orgViews} />
        <AdminStat label="Search appearances" value={views.searchAppearances} />
      </div>
      <AdminSearch
        action="/admin/activity"
        defaultValue={params.q}
        placeholder="Event name, e.g. profile view"
        label="Search activity events"
      />
      {partial ? (
        <p className="mb-3 border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="status">
          {events.total} events were recorded in the last 7 days. The breakdown below counts the newest {events.counted}{" "}
          only, so older events in the window are not included in these numbers.
        </p>
      ) : null}
      {rows.length === 0 ? (
        <EmptyState
          title={query ? "No events matched" : "No events yet"}
          body={
            query
              ? "Try another event name or clear the search."
              : "Named product events are recorded when people use the network. Counts here are last 7 days."
          }
          action={
            query ? (
              <Link href="/admin/activity" className="text-sm font-medium text-ops-link hover:underline">
                Clear search
              </Link>
            ) : null
          }
        />
      ) : (
        <AdminTable
          caption="Product events in the last 7 days"
          headers={["Event", "Count"]}
          minWidthClassName="min-w-[320px]"
          stickyActions={false}
          scrollHint={false}
        >
          {rows.map((row) => (
            <tr key={row.name}>
              <td className="px-3 py-2">
                <p className="font-medium">{adminActivityLabel(row.name)}</p>
                <p className="text-xs text-muted-foreground">{row.name}</p>
              </td>
              <td className="px-3 py-2 tabular-nums">{row.count}</td>
            </tr>
          ))}
        </AdminTable>
      )}
    </div>
  );
}
