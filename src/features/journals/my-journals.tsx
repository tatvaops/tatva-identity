import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { NotebookPen } from "lucide-react";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { InvitationResponse } from "@/features/journals/journal-manage";
import type { MyJournalInvitation, MyJournalItem } from "@/lib/domain/site-journal";
import { siteJournalPath } from "@/lib/domain/site-journal-routes";
import { cn } from "@/lib/utils";

const STATUS: Record<MyJournalItem["status"], { label: string; className: string }> = {
  draft: { label: "Draft", className: "border-border text-text-secondary" },
  pending_review: { label: "In review", className: "border-warning/30 bg-warning/5 text-warning" },
  published: { label: "Published", className: "border-success/25 bg-success/5 text-success" },
  archived: { label: "Archived", className: "border-border bg-surface-muted text-muted-foreground" },
};

const VISIBILITY: Record<MyJournalItem["visibility"], string> = {
  public: "Public",
  unlisted: "Unlisted",
  private: "Private",
};

function Tag({ children, className }: Readonly<{ children: React.ReactNode; className?: string }>) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm border border-border bg-white px-1.5 py-0.5 text-[11px] font-medium text-text-secondary",
        className,
      )}
    >
      {children}
    </span>
  );
}

function ago(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : formatDistanceToNow(date, { addSuffix: true });
}

/**
 * The signed-in member's own journals (owned or contributed to, any status)
 * and their open invitations, shown above the public directory.
 */
export function MyJournalsSection({
  journals,
  invitations,
}: Readonly<{ journals: MyJournalItem[]; invitations: MyJournalInvitation[] }>) {
  if (journals.length === 0 && invitations.length === 0) return null;
  return (
    <div className="mb-5 space-y-4 sm:mb-6 sm:space-y-5">
      {invitations.length > 0 ? (
        <section
          id="invitations"
          aria-labelledby="journal-invitations"
          className="scroll-mt-24 rounded-lg border border-brand/30 bg-secondary/50 p-3.5 sm:p-4"
        >
          <h2 id="journal-invitations" className="type-section">
            {invitations.length === 1 ? "You are invited to a journal" : `You are invited to ${invitations.length} journals`}
          </h2>
          <p className="mt-1 text-sm leading-6 text-text-secondary">
            Contributors add weekly entries alongside the owner. Nothing changes until you accept.
          </p>
          <ul className="mt-3 space-y-3 sm:mt-4 sm:space-y-4">
            {invitations.map((invite) => (
              <li
                key={invite.journalId}
                className="flex flex-col gap-2.5 rounded-md border border-border bg-white p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-foreground">{invite.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    From {invite.ownerName}
                    {invite.role ? ` · as ${invite.role}` : ""}
                    {ago(invite.invitedAt) ? ` · ${ago(invite.invitedAt)}` : ""}
                  </p>
                </div>
                <InvitationResponse journalId={invite.journalId} slug={invite.slug} title={invite.title} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {journals.length > 0 ? (
        <section aria-labelledby="my-journals">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id="my-journals" className="type-section">
              Your journals
            </h2>
            <p className="type-meta">Drafts, journals in review and private ones are visible only to you and contributors.</p>
          </div>
          <DirectoryList className="mt-3">
            {journals.map((journal) => {
              const status = STATUS[journal.status];
              const updated = ago(journal.updatedAt);
              return (
                <DirectoryListItem key={journal.id}>
                  <Link
                    href={siteJournalPath(journal.slug)}
                    className="flex min-h-[4.25rem] flex-col gap-1.5 px-3.5 py-3 hover:bg-surface-muted/70 focus-visible:bg-surface-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:py-3.5"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <NotebookPen className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="truncate text-sm font-medium text-foreground">{journal.title}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Tag className={status.className}>{status.label}</Tag>
                      <Tag>{VISIBILITY[journal.visibility]}</Tag>
                      <Tag>{journal.role === "owner" ? "Owner" : "Contributor"}</Tag>
                      {journal.moderationStatus === "restricted" ? (
                        <Tag className="border-destructive/30 bg-destructive/5 text-destructive">
                          Restricted by operators
                        </Tag>
                      ) : null}
                      {updated ? <span className="text-xs text-muted-foreground">Updated {updated}</span> : null}
                    </span>
                  </Link>
                </DirectoryListItem>
              );
            })}
          </DirectoryList>
        </section>
      ) : null}
    </div>
  );
}
