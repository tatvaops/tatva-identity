import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AdminHeader, AdminPager, AdminSearch, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { ADMIN_AUDIT_PAGE_SIZE, parseAdminPage, parseAdminQuery } from "@/features/admin/admin-list";
import { EmptyState } from "@/components/states/empty-state";
import { listAdminAudit } from "@/lib/admin/data";
import { requireOperatorPage } from "@/lib/admin/access";

export const metadata: Metadata = { title: "Audit" };

function auditEntityHref(kind: string | null | undefined, id: string | null | undefined): string | null {
  if (!kind || !id) return null;
  if (kind === "profile" || kind === "person") return `/admin/people/${id}`;
  if (kind === "organisation" || kind === "org") return `/admin/organisations/${id}`;
  if (kind === "job" || kind === "gig") return "/admin/opportunities";
  if (kind === "project") return "/admin/projects";
  if (kind === "content_report" || kind === "post") return "/admin/moderation";
  if (kind === "verification_request") return "/admin/verifications";
  return null;
}

function auditEntityLabel(kind: string | null | undefined, id: string | null | undefined): ReactNode {
  const short = id ? `${kind ?? "entity"} · ${id.slice(0, 8)}` : (kind ?? "—");
  const href = auditEntityHref(kind, id);
  if (!href) return short;
  return (
    <Link href={href} className="text-primary hover:underline">
      {short}
    </Link>
  );
}

export default async function AdminAuditPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ page?: string; q?: string }>;
}>) {
  await requireOperatorPage("/admin/audit");
  const params = await searchParams;
  const page = parseAdminPage(params.page);
  const query = parseAdminQuery(params.q);
  const { rows, total } = await listAdminAudit(page, query);
  return (
    <div>
      <AdminHeader
        title="Audit"
        body="What operators changed, including new people, organisations, projects and listings. Actor, action and entity only — no Aadhaar, payroll or Vertex tables."
      />
      <AdminSearch action="/admin/audit" defaultValue={query} placeholder="Action or entity, e.g. hide profile" label="Search the audit log" />
      {rows.length === 0 ? (
        <EmptyState
          title={query ? "No actions matched" : "No operator actions yet"}
          body={query ? "Try a different action or entity kind." : "Hide, verify, grant and close actions write a row here."}
        />
      ) : (
        <AdminTable caption="Operator audit log" headers={["When", "Operator", "Action", "Entity"]}>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3 text-muted-foreground">{adminDate(row.created_at)}</td>
              <td className="px-3 py-3">
                {row.actor ? (
                  <Link href={`/admin/people/${row.actor_id}`} className="hover:text-primary">
                    {row.actor.full_name}
                  </Link>
                ) : (
                  "—"
                )}
              </td>
              <td className="px-3 py-3 font-medium">{row.action.replaceAll("_", " ")}</td>
              <td className="px-3 py-3 text-xs text-muted-foreground">
                {auditEntityLabel(row.entity_kind, row.entity_id)}
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
      <AdminPager page={page} total={total} pageSize={ADMIN_AUDIT_PAGE_SIZE} href="/admin/audit" query={query} label="Audit pages" />
    </div>
  );
}
