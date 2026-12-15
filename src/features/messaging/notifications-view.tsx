"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { formatDistanceToNow, isToday } from "date-fns";
import { Bell, Briefcase, Hammer, MessageCircle, ShieldCheck, Users } from "lucide-react";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState } from "@/components/states/empty-state";
import { markNotificationRead } from "@/lib/actions/growth";
import { notificationMatches, type NotificationFilter } from "@/lib/domain/notification-inbox";
import { cn } from "@/lib/utils";
import type { NotificationRow } from "@/lib/types/identity";

type KindKey = "Message" | "Network" | "Opportunity" | "Verification" | "Work" | "Update";

function kindLabel(kind: string): KindKey {
  if (/message/i.test(kind)) return "Message";
  if (/connect|follow|network|endors|recommend|org_invite/i.test(kind)) return "Network";
  if (/job|gig|hire|quote|opportunit|application/i.test(kind)) return "Opportunity";
  if (/verif|passport|kyc|identity/i.test(kind)) return "Verification";
  if (/project|work|shift|ledger|comment|reaction/i.test(kind)) return "Work";
  return "Update";
}

const KIND_ICON: Record<KindKey, typeof Bell> = {
  Message: MessageCircle,
  Network: Users,
  Opportunity: Briefcase,
  Verification: ShieldCheck,
  Work: Hammer,
  Update: Bell,
};

function relativeTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : formatDistanceToNow(date, { addSuffix: true });
}

export function NotificationsView({ items }: Readonly<{ items: NotificationRow[] }>) {
  const [, start] = useTransition();
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const unread = items.filter((item) => !item.readAt).length;
  const shown = useMemo(() => items.filter((item) => notificationMatches(item, filter)), [items, filter]);
  if (items.length === 0) {
    return (
      <EmptyState
        title="No notifications yet"
        body="Follows, messages, applications, and verification updates land here as they happen."
        action={
          <Link
            href="/settings#notifications"
            className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
          >
            Notification preferences
          </Link>
        }
      />
    );
  }

  const today = shown.filter((item) => isToday(new Date(item.createdAt)));
  const earlier = shown.filter((item) => !isToday(new Date(item.createdAt)));
  const filters: { id: NotificationFilter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "unread", label: unread > 0 ? `Unread ${unread}` : "Unread" },
    { id: "opportunity", label: "Applications" },
    { id: "network", label: "Network" },
    { id: "message", label: "Messages" },
    { id: "verification", label: "Verification" },
  ];

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filter notifications">
        {filters.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={filter === item.id}
            onClick={() => setFilter(item.id)}
            className={cn(
              "inline-flex min-h-9 items-center rounded-full border px-3 text-sm font-medium",
              filter === item.id ? "border-brand bg-secondary text-brand" : "border-border bg-white text-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="mb-2.5 text-sm text-text-secondary sm:mb-3.5" role="status">
        {unread > 0 ? (
          <>
            <span className="font-semibold text-foreground">{unread} unread</span> · newest first
          </>
        ) : (
          "All caught up · newest first"
        )}
      </p>
      {shown.length === 0 ? (
        <EmptyState title="Nothing in this filter" body="Other updates are still in the full list." />
      ) : (
        <>
          <Group title="Today" rows={today} start={start} />
          <Group title="Earlier" rows={earlier} start={start} />
        </>
      )}
    </div>
  );
}

function Group({
  title,
  rows,
  start,
}: Readonly<{
  title: string;
  rows: NotificationRow[];
  start: ReturnType<typeof useTransition>[1];
}>) {
  if (rows.length === 0) return null;
  return (
    <section className="mb-4 sm:mb-5" aria-labelledby={`notifications-${title.toLowerCase()}`}>
      <h2 id={`notifications-${title.toLowerCase()}`} className="type-micro mb-2">
        {title}
      </h2>
      <DirectoryList>
        {rows.map((n) => {
          const kind = kindLabel(n.kind);
          const Icon = KIND_ICON[kind];
          const isUnread = !n.readAt;
          return (
            <DirectoryListItem key={n.id}>
              <Link
                href={n.href || "/notifications"}
                className={cn(
                  "relative flex gap-2.5 px-3 py-3 hover:bg-surface-muted/70 focus-visible:bg-surface-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:gap-3 sm:px-4 sm:py-3.5",
                  isUnread && "bg-secondary/50 before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-brand",
                )}
                onClick={() => {
                  if (!n.readAt) start(async () => { await markNotificationRead(n.id); });
                }}
              >
                <span
                  className={cn(
                    "mt-0.5 grid size-9 shrink-0 place-items-center rounded-md border",
                    isUnread ? "border-brand/20 bg-white text-brand" : "border-border bg-surface-muted text-muted-foreground",
                  )}
                  aria-hidden
                >
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="type-micro text-brand">{kind}</span>
                    <span className={cn("shrink-0 text-xs", isUnread ? "font-medium text-brand" : "text-muted-foreground")}>
                      {relativeTime(n.createdAt)}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "mt-1 block break-words text-sm",
                      isUnread ? "font-semibold text-foreground" : "font-medium text-text-secondary",
                    )}
                  >
                    {isUnread ? <span className="sr-only">Unread: </span> : null}
                    {n.title}
                  </span>
                  {n.body ? (
                    <span className="mt-1 line-clamp-2 block break-words text-sm leading-6 text-text-secondary">{n.body}</span>
                  ) : null}
                </span>
                {isUnread ? <span className="mt-2 size-2 shrink-0 rounded-full bg-brand" aria-hidden /> : null}
              </Link>
            </DirectoryListItem>
          );
        })}
      </DirectoryList>
    </section>
  );
}
