import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, AdminPager, AdminSearch, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { AdminCreateVerificationForm } from "@/features/admin/admin-create-forms";
import { AdminReviewForm } from "@/features/admin/admin-forms";
import {
  ADMIN_PAGE_SIZE,
  adminFilterHref,
  parseAdminCreateIntent,
  parseAdminPage,
  parseAdminQuery,
} from "@/features/admin/admin-list";
import { verificationApproval, verificationKindLabel } from "@/features/admin/admin-trust";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Badge } from "@/components/ui/badge";
import { AdminStatusTabs } from "@/features/admin/admin-ops";
import { listAdminChoices, listAdminVerifications, loadAdminStats } from "@/lib/admin/data";
import { requireOperatorPage } from "@/lib/admin/access";
import { humanizeKey } from "@/lib/domain/humanize";

export const metadata: Metadata = { title: "Verifications" };

export default async function AdminVerificationsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ status?: string; page?: string; q?: string; create?: string }>;
}>) {
  await requireOperatorPage("/admin/verifications");
  const params = await searchParams;
  const current = params.status === "approved" || params.status === "declined" ? params.status : "pending";
  const page = parseAdminPage(params.page);
  const query = parseAdminQuery(params.q);
  const [{ rows, total }, choices, stats] = await Promise.all([
    listAdminVerifications(current, page, query),
    listAdminChoices(),
    loadAdminStats(),
  ]);
  const openCreate = parseAdminCreateIntent(params.create);
  const reviewing = current === "pending";
  const statusParam = current === "pending" ? undefined : current;
  const keep = { q: query || undefined, status: statusParam };
  return (
    <div>
      <AdminHeader
        title="Verifications"
        body="Review identity, employment and trade requests, oldest first. Approval needs an evidence note."
      />
      <AdminCreateVerificationForm people={choices.people} defaultOpen={openCreate || rows.length === 0} />
      <AdminSearch
        action="/admin/verifications"
        defaultValue={query}
        placeholder="Name, handle or organisation"
        label="Search verification requests"
        hidden={{ status: statusParam }}
      />
      <AdminStatusTabs
        items={(["pending", "approved", "declined"] as const).map((value) => ({
          href: adminFilterHref("/admin/verifications", {
            ...keep,
            status: value === "pending" ? undefined : value,
          }),
          label: value.charAt(0).toUpperCase() + value.slice(1),
          active: current === value,
          count: value === "pending" && !query ? stats?.pendingVerifications : undefined,
        }))}
      />
      {current === "pending" && total > 0 ? (
        <p className="mb-3 text-sm text-muted-foreground">
          {total} pending{query ? " matching this search" : ""}, oldest first so the longest-waiting requests are reviewed before newer ones.
        </p>
      ) : null}
      {rows.length === 0 ? (
        <EmptyState
          title={query ? `No ${current} requests matched` : `No ${current} requests`}
          body={
            query
              ? "Try another name, handle or organisation, or clear the search."
              : "Verification requests from passports land here for a human reviewer."
          }
          action={
            query ? (
              <Link href={adminFilterHref("/admin/verifications", { status: statusParam })} className="text-sm font-medium text-ops-link hover:underline">
                Clear search
              </Link>
            ) : current === "pending" ? (
              <Link href="/admin/verifications?create=1#admin-create" className="text-sm font-medium text-ops-link hover:underline">
                File a verification request
              </Link>
            ) : (
              <Link href="/admin/verifications" className="text-sm font-medium text-ops-link hover:underline">
                Back to pending queue
              </Link>
            )
          }
        />
      ) : (
        <AdminTable
          caption={`${current} verification requests`}
          headers={["Person", "Kind", "Requested", "Note", reviewing ? "Review" : "Status"]}
          stackOnPhones={reviewing}
        >
          {rows.map((row) => (
            <tr key={row.id} id={`request-${row.id}`}>
              <td className="px-3 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {row.person ? (
                    <Link href={`/admin/people/${row.profile_id}`} className="font-medium hover:text-primary">
                      {row.person.full_name}
                    </Link>
                  ) : row.organisation ? (
                    <Link href={`/admin/organisations/${row.organisation_id}`} className="font-medium hover:text-primary">
                      {row.organisation.name}
                    </Link>
                  ) : (
                    "—"
                  )}
                  <DemoBadge id={row.profile_id ?? row.organisation_id} />
                </div>
                {row.person ? <p className="text-xs text-muted-foreground">@{row.person.handle}</p> : null}
                {reviewing ? (
                  // On phones the queue is a list of cards (stackOnPhones): the Kind, Requested and Note columns are
                  // hidden there, so the card repeats them under the name, above the full-width review form.
                  <div className="md:hidden">
                    <p className="mt-1 text-xs text-muted-foreground">
                      {verificationKindLabel(row.kind)} · {adminDate(row.created_at)}
                    </p>
                    {row.reviewer_note ? (
                      <p className="mt-1 text-sm break-words text-muted-foreground">Note: {row.reviewer_note}</p>
                    ) : null}
                  </div>
                ) : null}
              </td>
              <td className="px-3 py-3">{verificationKindLabel(row.kind)}</td>
              <td className="px-3 py-3 text-muted-foreground">{adminDate(row.created_at)}</td>
              <td className="max-w-xs px-3 py-3 text-muted-foreground">{row.reviewer_note ?? "—"}</td>
              <td className="px-3 py-3">
                {reviewing ? (
                  <AdminReviewForm
                    requestId={row.id}
                    approvable={verificationApproval(row).approvable}
                    approvalNote={verificationApproval(row).reason}
                  />
                ) : (
                  <Badge>{humanizeKey(row.status)}</Badge>
                )}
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
        query={query}
        params={{ status: current === "pending" ? undefined : current }}
        label="Verification pages"
      />
    </div>
  );
}
