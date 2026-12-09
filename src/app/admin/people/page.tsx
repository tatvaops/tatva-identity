import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, AdminPager, AdminSearch, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { Button } from "@/components/ui/button";
import { ADMIN_PAGE_SIZE, parseAdminCreateIntent, parseAdminPage, parseAdminQuery } from "@/features/admin/admin-list";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Badge } from "@/components/ui/badge";
import { AdminCreatePersonForm } from "@/features/admin/admin-create-forms";
import { listAdminPeople } from "@/lib/admin/data";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { requireOperatorPage } from "@/lib/admin/access";

export const metadata: Metadata = { title: "People" };

export default async function AdminPeoplePage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ q?: string; page?: string; create?: string }>;
}>) {
  await requireOperatorPage("/admin/people");
  const params = await searchParams;
  const page = parseAdminPage(params.page);
  const query = parseAdminQuery(params.q);
  const { rows, total } = await listAdminPeople(query, page);
  const openCreate = parseAdminCreateIntent(params.create) || (rows.length === 0 && !query);
  return (
    <div>
      <AdminHeader
        title="People"
        body="Add a live passport, upload photos, set verification flags, or hide a profile from public discovery. Hidden profiles stay visible to their owner."
      />
      <AdminCreatePersonForm defaultOpen={openCreate} />
      <AdminSearch action="/admin/people" defaultValue={query} placeholder="Name, handle or city" label="Search people" />
      {rows.length === 0 ? (
        <EmptyState title="No people matched" body="Add a person above, or try a different handle or city." />
      ) : (
        <AdminTable caption="People" headers={["Person", "Location", "Flags", "Hidden", "Joined", ""]}>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link href={`/admin/people/${row.id}`} className="font-medium hover:text-primary">
                    {row.full_name}
                  </Link>
                  <DemoBadge id={row.id} />
                </div>
                <p className="text-xs text-muted-foreground">
                  @{row.handle} ·{" "}
                  <Link href={personPublicHref(row.handle, row.occupation_mode)} className="text-primary hover:underline">
                    Public page
                  </Link>
                </p>
                <p className="text-xs text-muted-foreground">{row.headline}</p>
              </td>
              <td className="px-3 py-3 text-muted-foreground">{row.city ?? "—"}</td>
              <td className="px-3 py-3">
                <div className="flex flex-wrap gap-1">
                  {row.identity_verified ? <Badge variant="verify">Identity</Badge> : null}
                  {row.employment_verified ? <Badge variant="success">Employment</Badge> : null}
                  {row.trade_verified ? <Badge variant="primary">Trade</Badge> : null}
                </div>
              </td>
              <td className="px-3 py-3">{row.admin_hidden ? <Badge variant="warning">Hidden</Badge> : "Visible"}</td>
              <td className="px-3 py-3 text-muted-foreground">{adminDate(row.created_at)}</td>
              <td className="px-3 py-3 text-right">
                <Button asChild size="sm" variant="outline">
                  <Link href={`/admin/people/${row.id}`}>Manage</Link>
                </Button>
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
      <AdminPager page={page} total={total} pageSize={ADMIN_PAGE_SIZE} href="/admin/people" query={query} label="People pages" />
    </div>
  );
}
