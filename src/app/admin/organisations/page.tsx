import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, AdminPager, AdminSearch, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { Button } from "@/components/ui/button";
import { AdminActionButton } from "@/features/admin/admin-action";
import {
  ADMIN_PAGE_SIZE,
  adminFilterHref,
  adminOrganisationPublicHref,
  parseAdminCreateIntent,
  parseAdminPage,
  parseAdminQuery,
  parseAdminSource,
  parseAdminVisibility,
} from "@/features/admin/admin-list";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import { OrgMonogram } from "@/components/identity/visuals";
import { Badge } from "@/components/ui/badge";
import { AdminCreateOrganisationForm } from "@/features/admin/admin-create-forms";
import { organisationTypeLabel } from "@/lib/domain/org-config";
import { AdminStatusTabs } from "@/features/admin/admin-ops";
import { adminHideOrganisation } from "@/lib/admin/actions";
import { listAdminOrganisations, loadAdminStats } from "@/lib/admin/data";
import { requireOperatorPage } from "@/lib/admin/access";

export const metadata: Metadata = { title: "Organisations" };

export default async function AdminOrganisationsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ q?: string; page?: string; create?: string; visibility?: string; source?: string }>;
}>) {
  await requireOperatorPage("/admin/organisations");
  const params = await searchParams;
  const page = parseAdminPage(params.page);
  const query = parseAdminQuery(params.q);
  const visibility = parseAdminVisibility(params.visibility);
  const source = parseAdminSource(params.source);
  const [{ rows, total }, stats] = await Promise.all([
    listAdminOrganisations(query, page, visibility, source),
    loadAdminStats(),
  ]);
  const openCreate =
    parseAdminCreateIntent(params.create) || (rows.length === 0 && !query && visibility === "all" && source === "all");
  const visibilityParam = visibility === "all" ? undefined : visibility;
  const sourceParam = source === "all" ? undefined : source;
  const keep = { q: query || undefined, visibility: visibilityParam, source: sourceParam };
  return (
    <div>
      <AdminHeader
        title="Organisations"
        body="Add companies and brands, upload logos and covers, and hide a page from discovery when needed."
      />
      <AdminCreateOrganisationForm defaultOpen={openCreate} />
      <AdminStatusTabs
        items={[
          {
            href: adminFilterHref("/admin/organisations", { ...keep, visibility: undefined }),
            label: "All",
            active: visibility === "all",
            count: source === "all" ? stats?.organisations : undefined,
          },
          {
            href: adminFilterHref("/admin/organisations", { ...keep, visibility: "visible" }),
            label: "Visible",
            active: visibility === "visible",
            count: source === "all" && stats ? Math.max(0, stats.organisations - stats.hiddenOrganisations) : undefined,
          },
          {
            href: adminFilterHref("/admin/organisations", { ...keep, visibility: "hidden" }),
            label: "Hidden",
            active: visibility === "hidden",
            count: source === "all" ? stats?.hiddenOrganisations : undefined,
          },
        ]}
      />
      <AdminStatusTabs
        items={[
          {
            href: adminFilterHref("/admin/organisations", { ...keep, source: undefined }),
            label: "Any source",
            active: source === "all",
          },
          {
            href: adminFilterHref("/admin/organisations", { ...keep, source: "live" }),
            label: "Live",
            active: source === "live",
          },
          {
            href: adminFilterHref("/admin/organisations", { ...keep, source: "demo" }),
            label: "Demo",
            active: source === "demo",
          },
        ]}
      />
      <AdminSearch
        action="/admin/organisations"
        defaultValue={query}
        placeholder="Name, slug or city"
        label="Search organisations"
        hidden={{ visibility: visibilityParam, source: sourceParam }}
      />
      {rows.length === 0 ? (
        <EmptyState
          title="No organisations matched"
          body={
            source === "live"
              ? "No live organisations matched. Clear the Live filter if you need demonstration brands."
              : source === "demo"
                ? "No demonstration organisations matched. Clear the Demo filter to see live brands."
                : "Add an organisation above, or search a different name."
          }
          action={
            query || visibility !== "all" || source !== "all" ? (
              <Link href="/admin/organisations" className="text-sm font-medium text-ops-link hover:underline">
                Clear filters
              </Link>
            ) : (
              <Link href="/admin/organisations?create=1#admin-create" className="text-sm font-medium text-ops-link hover:underline">
                Add an organisation
              </Link>
            )
          }
        />
      ) : (
        <AdminTable caption="Organisations" headers={["Organisation", "Type", "Location", "Visibility", "Created", "Actions"]}>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">
                {/* As on People: min-w-52 keeps the one-line Created date and buttons from squeezing this column. */}
                <div className="flex min-w-52 items-center gap-2.5">
                  <OrgMonogram name={row.name} size={32} src={row.logo_path} loading="lazy" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link href={`/admin/organisations/${row.id}`} className="font-medium hover:text-primary">
                        {row.name}
                      </Link>
                      <DemoBadge id={row.id} />
                    </div>
                    {/* As on People: from md up a long slug wraps inside the column; phones scroll and keep it whole. */}
                    <p className="text-xs text-muted-foreground md:[overflow-wrap:anywhere]">
                      /{row.slug} ·{" "}
                      <Link href={adminOrganisationPublicHref(row.passport_kind, row.slug)} className="whitespace-nowrap text-primary hover:underline">
                        Public page
                      </Link>
                    </p>
                  </div>
                </div>
              </td>
              <td className="px-3 py-3">
                {row.organisation_type ? organisationTypeLabel(row.organisation_type) : "—"}
              </td>
              <td className="px-3 py-3 text-muted-foreground">{row.city ?? "—"}</td>
              <td className="px-3 py-3">{row.admin_hidden ? <Badge variant="warning">Hidden</Badge> : "Visible"}</td>
              <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{adminDate(row.created_at)}</td>
              <td className="px-3 py-3">
                <div className="flex flex-nowrap items-center justify-end gap-1">
                  <AdminActionButton
                    label={row.admin_hidden ? "Unhide" : "Hide"}
                    action={adminHideOrganisation.bind(null, row.id, !row.admin_hidden)}
                    confirm={row.admin_hidden ? `Return ${row.name} to public discovery?` : `Hide ${row.name} from public discovery?`}
                    confirmBody={
                      row.admin_hidden
                        ? "The organisation page becomes discoverable again."
                        : "The organisation page leaves public directories and search. Nothing is deleted."
                    }
                    successMessage={row.admin_hidden ? "Organisation visible again" : "Organisation hidden"}
                  />
                  <Button asChild size="sm" variant="outline" className="h-11 sm:h-8">
                    <Link href={`/admin/organisations/${row.id}`}>Manage</Link>
                  </Button>
                </div>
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
        params={{ visibility: visibilityParam, source: sourceParam }}
        label="Organisation pages"
      />
    </div>
  );
}
