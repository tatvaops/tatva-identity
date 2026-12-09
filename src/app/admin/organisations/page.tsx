import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, AdminPager, AdminSearch, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { AdminActionButton } from "@/features/admin/admin-action";
import {
  ADMIN_PAGE_SIZE,
  adminOrganisationPublicHref,
  parseAdminCreateIntent,
  parseAdminPage,
  parseAdminQuery,
} from "@/features/admin/admin-list";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Badge } from "@/components/ui/badge";
import { AdminCreateOrganisationForm } from "@/features/admin/admin-create-forms";
import { adminHideOrganisation } from "@/lib/admin/actions";
import { listAdminOrganisations } from "@/lib/admin/data";
import { requireOperatorPage } from "@/lib/admin/access";

export const metadata: Metadata = { title: "Organisations" };

export default async function AdminOrganisationsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ q?: string; page?: string; create?: string }>;
}>) {
  await requireOperatorPage("/admin/organisations");
  const params = await searchParams;
  const page = parseAdminPage(params.page);
  const query = parseAdminQuery(params.q);
  const { rows, total } = await listAdminOrganisations(query, page);
  const openCreate = parseAdminCreateIntent(params.create) || (rows.length === 0 && !query);
  return (
    <div>
      <AdminHeader
        title="Organisations"
        body="Add a live company or brand, upload cover and logo, then hide from discovery if needed. This is not Vertex company operations."
      />
      <AdminCreateOrganisationForm defaultOpen={openCreate} />
      <AdminSearch action="/admin/organisations" defaultValue={query} placeholder="Name, slug or city" label="Search organisations" />
      {rows.length === 0 ? (
        <EmptyState title="No organisations matched" body="Add an organisation above, or search a different name." />
      ) : (
        <AdminTable caption="Organisations" headers={["Organisation", "Type", "Location", "Hidden", "Created", "Actions"]}>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link href={`/admin/organisations/${row.id}`} className="font-medium hover:text-primary">
                    {row.name}
                  </Link>
                  <DemoBadge id={row.id} />
                </div>
                <p className="text-xs text-muted-foreground">
                  /{row.slug} ·{" "}
                  <Link href={adminOrganisationPublicHref(row.passport_kind, row.slug)} className="text-primary hover:underline">
                    Public page
                  </Link>
                </p>
              </td>
              <td className="px-3 py-3">{row.organisation_type?.replaceAll("_", " ")}</td>
              <td className="px-3 py-3 text-muted-foreground">{row.city ?? "—"}</td>
              <td className="px-3 py-3">{row.admin_hidden ? <Badge variant="warning">Hidden</Badge> : "Visible"}</td>
              <td className="px-3 py-3 text-muted-foreground">{adminDate(row.created_at)}</td>
              <td className="px-3 py-3">
                <AdminActionButton
                  label={row.admin_hidden ? "Unhide" : "Hide"}
                  variant={row.admin_hidden ? "outline" : "destructive"}
                  action={adminHideOrganisation.bind(null, row.id, !row.admin_hidden)}
                  confirm={row.admin_hidden ? `Return ${row.name} to public discovery?` : `Hide ${row.name} from public discovery?`}
                  confirmBody={
                    row.admin_hidden
                      ? "The organisation page becomes discoverable again."
                      : "The organisation page leaves public directories and search. Nothing is deleted."
                  }
                  successMessage={row.admin_hidden ? "Organisation visible again" : "Organisation hidden"}
                />
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
      <AdminPager
        page={page}
        total={total}
        pageSize={ADMIN_PAGE_SIZE}
        href="/admin/organisations"
        query={query}
        label="Organisation pages"
      />
    </div>
  );
}
