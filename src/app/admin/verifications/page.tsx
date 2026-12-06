import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, AdminPager, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { AdminCreateVerificationForm } from "@/features/admin/admin-create-forms";
import { AdminReviewForm } from "@/features/admin/admin-forms";
import { ADMIN_PAGE_SIZE, parseAdminPage } from "@/features/admin/admin-list";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Badge } from "@/components/ui/badge";
import { listAdminChoices, listAdminVerifications } from "@/lib/admin/data";

export const metadata: Metadata = { title: "Verifications" };

export default async function AdminVerificationsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ status?: string; page?: string }>;
}>) {
  const params = await searchParams;
  const current = params.status === "approved" || params.status === "declined" ? params.status : "pending";
  const page = parseAdminPage(params.page);
  const [{ rows, total }, choices] = await Promise.all([listAdminVerifications(current, page), listAdminChoices()]);
  return (
    <div>
      <AdminHeader
        title="Verifications"
        body="File a new identity, employment or trade request, then approve it. Approval sets the matching public flag. This does not mint a Vertex credential."
      />
      <AdminCreateVerificationForm people={choices.people} />
      <nav aria-label="Request status" className="mb-4 flex gap-3 text-sm">
        {(["pending", "approved", "declined"] as const).map((value) => (
          <Link
            key={value}
            href={value === "pending" ? "/admin/verifications" : `/admin/verifications?status=${value}`}
            aria-current={current === value ? "page" : undefined}
            className={current === value ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground"}
          >
            {value}
          </Link>
        ))}
      </nav>
      {current === "pending" && total > 0 ? (
        <p className="mb-3 text-sm text-muted-foreground">
          {total} pending, oldest first so the longest-waiting requests are reviewed before newer ones.
        </p>
      ) : null}
      {rows.length === 0 ? (
        <EmptyState title={`No ${current} requests`} body="Verification requests from passports land here for a human reviewer." />
      ) : (
        <AdminTable
          caption={`${current} verification requests`}
          headers={["Person", "Kind", "Requested", "Note", current === "pending" ? "Review" : "Status"]}
        >
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {row.person ? (
                    <Link href={`/admin/people/${row.profile_id}`} className="font-medium hover:text-primary">
                      {row.person.full_name}
                    </Link>
                  ) : (
                    "—"
                  )}
                  <DemoBadge id={row.profile_id} />
                </div>
                {row.person ? <p className="text-xs text-muted-foreground">@{row.person.handle}</p> : null}
              </td>
              <td className="px-3 py-3">{row.kind}</td>
              <td className="px-3 py-3 text-muted-foreground">{adminDate(row.created_at)}</td>
              <td className="max-w-xs px-3 py-3 text-muted-foreground">{row.reviewer_note ?? "—"}</td>
              <td className="px-3 py-3">
                {current === "pending" ? <AdminReviewForm requestId={row.id} /> : <Badge>{row.status}</Badge>}
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
      <AdminPager
        page={page}
        total={total}
        pageSize={ADMIN_PAGE_SIZE}
        href="/admin/verifications"
        params={{ status: current === "pending" ? undefined : current }}
        label="Verification pages"
      />
    </div>
  );
}
