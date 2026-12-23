"use client";

import Link from "next/link";
import { AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { AdminActionButton } from "@/features/admin/admin-action";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/states/empty-state";
import { adminPatchSiteJournal, adminPublishSiteJournalWithAi } from "@/lib/admin/site-journal-actions";
import { journalHealthLabel, journalStatusLabel, type SiteJournalRow } from "@/lib/domain/site-journal";
import { siteJournalPath } from "@/lib/domain/site-journal-routes";

export function SiteJournalsTable({ rows, filtered = false }: Readonly<{ rows: SiteJournalRow[]; filtered?: boolean }>) {
  if (rows.length === 0) {
    return filtered ? (
      <EmptyState
        title="No journals matched"
        body="Try a different title, city or status."
        action={
          <Link href="/admin/site-journals" className="text-sm font-medium text-ops-link hover:underline">
            Clear filters
          </Link>
        }
      />
    ) : (
      <EmptyState
        title="No site journals"
        body="When someone starts a diary, it appears here for review."
        action={
          <Link href="/journals" className="text-sm font-medium text-ops-link hover:underline">
            Open public journals
          </Link>
        }
      />
    );
  }
  return (
    <AdminTable caption="Site journals" headers={["Journal", "City", "Status", "Health", "Updated", "Actions"]}>
      {rows.map((row) => (
        <tr key={row.id}>
          <td className="px-3 py-3">
            <Link href={siteJournalPath(row.slug)} className="font-medium hover:text-primary">
              {row.title}
            </Link>
          </td>
          <td className="px-3 py-3 text-muted-foreground">{row.city ?? "—"}</td>
          <td className="px-3 py-3">
            <Badge variant="outline">{journalStatusLabel(row.status)}</Badge>
          </td>
          <td className="px-3 py-3">{journalHealthLabel(row.health_status) || "—"}</td>
          <td className="px-3 py-3 text-muted-foreground">{adminDate(row.updated_at ?? row.created_at)}</td>
          <td className="px-3 py-3">
            <div className="flex flex-wrap gap-1">
              {row.status === "pending_review" || row.status === "draft" ? (
                <>
                  <AdminActionButton
                    label="Publish with AI"
                    variant="default"
                    confirm={`Publish "${row.title}" with AI summaries?`}
                    confirmBody="The journal becomes public. A labelled AI summary and per-entry insights are generated from the entries only. Site journals are not verified projects."
                    successMessage="Journal published with labelled AI summary"
                    action={() => adminPublishSiteJournalWithAi(row.id)}
                  />
                  <AdminActionButton
                    label="Publish"
                    confirm={`Publish "${row.title}"?`}
                    confirmBody="The journal becomes public on the site journals directory without an AI summary."
                    successMessage="Journal published"
                    action={() => adminPatchSiteJournal(row.id, { status: "published" })}
                  />
                </>
              ) : null}
              {row.status === "published" ? (
                <AdminActionButton
                  label="Archive"
                  confirm={`Archive "${row.title}"?`}
                  confirmBody="The journal is taken off the public directory. You can restore it to draft later."
                  successMessage="Journal archived"
                  action={() => adminPatchSiteJournal(row.id, { status: "archived" })}
                />
              ) : null}
              {row.status === "archived" ? (
                <AdminActionButton
                  label="Restore to draft"
                  confirm={`Restore "${row.title}" to draft?`}
                  confirmBody="The journal stays off the public directory until it is published again."
                  successMessage="Journal restored to draft"
                  action={() => adminPatchSiteJournal(row.id, { status: "draft" })}
                />
              ) : null}
            </div>
          </td>
        </tr>
      ))}
    </AdminTable>
  );
}
