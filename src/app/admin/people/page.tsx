import type { Metadata } from "next";
import Link from "next/link";
import { AdminFlagCell, AdminHeader, AdminPager, AdminSearch, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { Button } from "@/components/ui/button";
import {
  ADMIN_PAGE_SIZE,
  adminFilterHref,
  parseAdminCreateIntent,
  parseAdminPage,
  parseAdminQuery,
  parseAdminSource,
  parseAdminVisibility,
} from "@/features/admin/admin-list";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import { InitialsAvatar } from "@/components/identity/visuals";
import { Badge } from "@/components/ui/badge";
import { AdminActionButton } from "@/features/admin/admin-action";
import { AdminCreatePersonForm } from "@/features/admin/admin-create-forms";
import { AdminStatusTabs } from "@/features/admin/admin-ops";
import { adminHideProfile } from "@/lib/admin/actions";
import { listAdminPeople, loadAdminStats } from "@/lib/admin/data";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { requireOperatorPage } from "@/lib/admin/access";

export const metadata: Metadata = { title: "People" };

export default async function AdminPeoplePage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ q?: string; page?: string; create?: string; visibility?: string; source?: string }>;
}>) {
  await requireOperatorPage("/admin/people");
  const params = await searchParams;
  const page = parseAdminPage(params.page);
  const query = parseAdminQuery(params.q);
  const visibility = parseAdminVisibility(params.visibility);
  const source = parseAdminSource(params.source);
  const [{ rows, total }, stats] = await Promise.all([
    listAdminPeople(query, page, visibility, source),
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
        title="People"
        body="Add a live passport, upload photos, set verification flags, or hide a profile from public discovery. Hidden profiles stay visible to their owner."
      />
      <AdminCreatePersonForm defaultOpen={openCreate} />
      <AdminStatusTabs
        items={[
          {
            href: adminFilterHref("/admin/people", { ...keep, visibility: undefined }),
            label: "All",
            active: visibility === "all",
            count: source === "all" ? stats?.people : undefined,
          },
          {
            href: adminFilterHref("/admin/people", { ...keep, visibility: "visible" }),
            label: "Visible",
            active: visibility === "visible",
            count: source === "all" && stats ? Math.max(0, stats.people - stats.hiddenPeople) : undefined,
          },
          {
            href: adminFilterHref("/admin/people", { ...keep, visibility: "hidden" }),
            label: "Hidden",
            active: visibility === "hidden",
            count: source === "all" ? stats?.hiddenPeople : undefined,
          },
        ]}
      />
      <AdminStatusTabs
        items={[
          {
            href: adminFilterHref("/admin/people", { ...keep, source: undefined }),
            label: "Any source",
            active: source === "all",
          },
          {
            href: adminFilterHref("/admin/people", { ...keep, source: "live" }),
            label: "Live",
            active: source === "live",
          },
          {
            href: adminFilterHref("/admin/people", { ...keep, source: "demo" }),
            label: "Demo",
            active: source === "demo",
          },
        ]}
      />
      <AdminSearch
        action="/admin/people"
        defaultValue={query}
        placeholder="Name, handle or city"
        label="Search people"
        hidden={{ visibility: visibilityParam, source: sourceParam }}
      />
      {rows.length === 0 ? (
        <EmptyState
          title="No people matched"
          body={
            source === "live"
              ? "No live passports matched. Clear the Live filter if you need demonstration rows."
              : source === "demo"
                ? "No demonstration people matched. Clear the Demo filter to see live passports."
                : "Add a person above, or try a different handle or city."
          }
          action={
            query || visibility !== "all" || source !== "all" ? (
              <Link href="/admin/people" className="text-sm font-medium text-ops-link hover:underline">
                Clear filters
              </Link>
            ) : (
              <Link href="/admin/people?create=1#admin-create" className="text-sm font-medium text-ops-link hover:underline">
                Add a person
              </Link>
            )
          }
        />
      ) : (
        <AdminTable caption="People" headers={["Person", "Location", "Flags", "Visibility", "Joined", ""]}>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">
                {/* Joined and the buttons stay on one line, so min-w-52 stops them squeezing this column: a narrow
                    table scrolls sideways instead, with the actions pinned from md. */}
                <div className="flex min-w-52 items-center gap-2.5">
                  <InitialsAvatar
                    size={32}
                    loading="lazy"
                    src={row.avatar_path}
                    initials={initialsFromName(row.full_name)}
                    hue={hueFromId(row.id)}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link href={`/admin/people/${row.id}`} className="font-medium hover:text-primary">
                        {row.full_name}
                      </Link>
                      <DemoBadge id={row.id} />
                    </div>
                    {/* From md up a long handle wraps inside the column instead of widening the table; phones scroll
                        the table sideways and keep the handle on one line. */}
                    <p className="text-xs text-muted-foreground md:[overflow-wrap:anywhere]">
                      @{row.handle} ·{" "}
                      <Link href={personPublicHref(row.handle, row.occupation_mode)} className="whitespace-nowrap text-primary hover:underline">
                        Public page
                      </Link>
                    </p>
                    <p className="text-xs text-muted-foreground">{row.headline}</p>
                  </div>
                </div>
              </td>
              <td className="px-3 py-3 text-muted-foreground">{row.city ?? "—"}</td>
              <td className="px-3 py-3">
                <AdminFlagCell
                  flags={[
                    { show: row.identity_verified, label: "Identity", variant: "verify" },
                    { show: row.employment_verified, label: "Employment", variant: "success" },
                    { show: row.trade_verified, label: "Trade", variant: "primary" },
                  ]}
                />
              </td>
              <td className="px-3 py-3">{row.admin_hidden ? <Badge variant="warning">Hidden</Badge> : "Visible"}</td>
              <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{adminDate(row.created_at)}</td>
              <td className="px-3 py-3">
                <div className="flex flex-nowrap items-center justify-end gap-1">
                  <AdminActionButton
                    label={row.admin_hidden ? "Unhide" : "Hide"}
                    action={adminHideProfile.bind(null, row.id, !row.admin_hidden)}
                    confirm={
                      row.admin_hidden
                        ? `Return ${row.full_name} to public discovery?`
                        : `Hide ${row.full_name} from public discovery?`
                    }
                    confirmBody={
                      row.admin_hidden
                        ? "Their public profile and passport become discoverable again."
                        : "Their public profile and passport leave directories and search. The owner can still see their own profile."
                    }
                    successMessage={row.admin_hidden ? "Profile visible again" : "Profile hidden"}
                  />
                  <Button asChild size="sm" variant="outline" className="h-11 sm:h-8">
                    <Link href={`/admin/people/${row.id}`}>Manage</Link>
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
        href="/admin/people"
        query={query}
        params={{ visibility: visibilityParam, source: sourceParam }}
        label="People pages"
      />
    </div>
  );
}
