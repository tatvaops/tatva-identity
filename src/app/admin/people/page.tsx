import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, AdminPager, AdminSearch, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { AdminActionButton } from "@/features/admin/admin-action";
import { ADMIN_PAGE_SIZE, parseAdminPage, parseAdminQuery } from "@/features/admin/admin-list";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Badge } from "@/components/ui/badge";
import { AdminCreatePersonForm } from "@/features/admin/admin-create-forms";
import { adminHideProfile, adminSetProfileVerification } from "@/lib/admin/actions";
import { listAdminPeople } from "@/lib/admin/data";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { requireOperatorPage } from "@/lib/admin/access";

export const metadata: Metadata = { title: "People" };

export default async function AdminPeoplePage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ q?: string; page?: string }>;
}>) {
  await requireOperatorPage("/admin/people");
  const params = await searchParams;
  const page = parseAdminPage(params.page);
  const query = parseAdminQuery(params.q);
  const { rows, total } = await listAdminPeople(query, page);
  return (
    <div>
      <AdminHeader
        title="People"
        body="Add a live passport, upload photos, set verification flags, or hide a profile from public discovery. Hidden profiles stay visible to their owner."
      />
      <AdminCreatePersonForm />
      <AdminSearch action="/admin/people" defaultValue={query} placeholder="Name, handle or city" label="Search people" />
      {rows.length === 0 ? (
        <EmptyState title="No people matched" body="Add a person above, or try a different handle or city." />
      ) : (
        <AdminTable caption="People" headers={["Person", "Location", "Flags", "Hidden", "Joined", "Actions"]}>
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
              <td className="px-3 py-3">
                <div className="flex flex-wrap gap-1">
                  <AdminActionButton
                    label={row.admin_hidden ? "Unhide" : "Hide"}
                    variant={row.admin_hidden ? "outline" : "destructive"}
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
                  <AdminActionButton
                    label={row.identity_verified ? "Clear ID" : "Verify ID"}
                    action={adminSetProfileVerification.bind(null, row.id, "identity", !row.identity_verified)}
                    confirm={
                      row.identity_verified
                        ? `Clear the identity check for ${row.full_name}?`
                        : `Mark ${row.full_name} identity verified?`
                    }
                    evidenceLabel="Evidence note"
                    confirmBody="This changes the public Identity badge on their passport immediately."
                    successMessage={row.identity_verified ? "Identity check cleared" : "Identity marked verified"}
                  />
                </div>
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
      <AdminPager page={page} total={total} pageSize={ADMIN_PAGE_SIZE} href="/admin/people" query={query} label="People pages" />
    </div>
  );
}
