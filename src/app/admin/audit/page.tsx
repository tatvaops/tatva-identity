import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AdminHeader, AdminPager, AdminSearch, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { ADMIN_AUDIT_PAGE_SIZE, parseAdminPage, parseAdminQuery } from "@/features/admin/admin-list";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import { auditEntityHref } from "@/lib/admin/audit-links";
import { AUDIT_ACTION_LABELS, AUDIT_ENTITY_KIND_LABELS, listAdminAudit } from "@/lib/admin/data";
import { requireOperatorPage } from "@/lib/admin/access";
import { labelFor } from "@/lib/domain/humanize";

export const metadata: Metadata = { title: "Audit" };

// The labels live beside listAdminAudit, whose search matches them, so what this page shows can be searched for.
function auditActionLabel(action: string) {
  return labelFor(AUDIT_ACTION_LABELS, action, "—");
}

function auditEntityLabel(row: {
  entity_kind: string | null;
  entity_id: string | null;
  entity_name: string | null;
}): ReactNode {
  const { entity_kind: kind, entity_id: id, entity_name: name } = row;
  if (!kind && !id) return "—";
  const kindLabel = labelFor(AUDIT_ENTITY_KIND_LABELS, kind, "Record");
  // The record's name while it has one; otherwise the start of its id, so rows can still be told apart.
  const detail = name ?? id?.slice(0, 8);
  const text = detail ? `${kindLabel} · ${detail}` : kindLabel;
  const href = auditEntityHref(kind, id);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {href ? (
        <Link href={href} className="text-primary hover:underline">
          {text}
        </Link>
      ) : (
        text
      )}
      <DemoBadge id={id} />
    </span>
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
        body="Who changed what, and on which record, newest first."
      />
      <AdminSearch action="/admin/audit" defaultValue={query} placeholder="Action or entity, e.g. hide profile" label="Search the audit log" />
      {rows.length === 0 ? (
        <EmptyState
          title={query ? "No actions matched" : "No operator actions yet"}
          body={query ? "Try a different action or entity kind." : "Hide, verify, grant and close actions write a row here."}
          action={
            query ? (
              <Link href="/admin/audit" className="text-sm font-medium text-ops-link hover:underline">
                Clear search
              </Link>
            ) : (
              <Link href="/admin" className="text-sm font-medium text-ops-link hover:underline">
                Back to overview
              </Link>
            )
          }
        />
      ) : (
        <AdminTable caption="Operator audit log" headers={["When", "Action", "Operator", "Entity"]} stickyActions={false}>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3 text-muted-foreground">{adminDate(row.created_at)}</td>
              <td className="px-3 py-3 font-medium">{auditActionLabel(row.action)}</td>
              <td className="px-3 py-3">
                {row.actor ? (
                  <Link href={`/admin/people/${row.actor_id}`} className="hover:text-primary">
                    {row.actor.full_name}
                  </Link>
                ) : (
                  "—"
                )}
              </td>
              <td className="px-3 py-3 text-xs text-muted-foreground">{auditEntityLabel(row)}</td>
            </tr>
          ))}
        </AdminTable>
      )}
      <AdminPager page={page} total={total} pageSize={ADMIN_AUDIT_PAGE_SIZE} href="/admin/audit" query={query} label="Audit pages" />
    </div>
  );
}
