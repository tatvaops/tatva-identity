"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import {
  Award,
  Bell,
  BellRing,
  Briefcase,
  Building2,
  Check,
  ChevronRight,
  Flag,
  FolderKanban,
  Hammer,
  Handshake,
  MessageCircle,
  MessageSquare,
  NotebookPen,
  PenLine,
  Quote,
  ShieldCheck,
  ThumbsUp,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { InitialsAvatar } from "@/components/identity/visuals";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import {
  groupNotificationsByDay,
  groupNotificationsByIndiaDay,
  notificationExactTime,
  notificationTimeLabel,
} from "@/features/messaging/notification-groups";
import { useHydrated } from "@/features/messaging/use-hydrated";
import { markNotificationRead } from "@/lib/actions/growth";
import { acceptConnection, declineConnection, toggleFollowPerson } from "@/lib/actions/network";
import {
  isAlertKind,
  NOTIFICATION_GROUP_LABEL,
  notificationGroup,
  notificationMatches,
  type InboxNotification,
  type NotificationAction,
  type NotificationFilter,
} from "@/lib/domain/notification-inbox";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";
import type { NotificationRow } from "@/lib/types/identity";

type KindKey = "Message" | "Network" | "Opportunity" | "Job alert" | "Verification" | "Work" | "Update";

function kindLabel(kind: string): KindKey {
  if (isAlertKind(kind)) return "Job alert";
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
  "Job alert": BellRing,
  Verification: ShieldCheck,
  Work: Hammer,
  Update: Bell,
};

function relativeTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : formatDistanceToNow(date, { addSuffix: true });
}

const TEXT_LINK =
  "inline-flex min-h-11 items-center rounded-sm text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:min-h-0";

export function NotificationsView({ items }: Readonly<{ items: NotificationRow[] }>) {
  const [, start] = useTransition();
  const [filter, setFilter] = useState<NotificationFilter>("all");
  // "Today" and "5 minutes ago" depend on the viewer's clock and time zone, which the server
  // (UTC) does not share. Until hydration the list is one group without times; then it splits.
  const hydrated = useHydrated();
  const unread = items.filter((item) => !item.readAt).length;
  const shown = useMemo(() => items.filter((item) => notificationMatches(item, filter)), [items, filter]);
  if (items.length === 0) {
    return (
      <EmptyState
        title="No notifications yet"
        body="Follows, messages, applications and verification updates land here as they happen. Nothing has reached this account so far."
        action={
          <>
            <Link href="/professionals" className={TEXT_LINK}>
              Find people to follow
            </Link>
            <Link href="/settings#notifications" className={TEXT_LINK}>
              Notification preferences
            </Link>
          </>
        }
      />
    );
  }

  const groups = groupNotificationsByDay(shown, hydrated ? new Date() : null);
  const countFor = (id: NotificationFilter) => items.filter((item) => notificationMatches(item, id)).length;
  const filters: { id: NotificationFilter; label: string; count: number | null }[] = [
    { id: "all", label: "All", count: null },
    { id: "unread", label: "Unread", count: unread },
    { id: "opportunity", label: "Applications", count: countFor("opportunity") },
    { id: "alert", label: "Job alerts", count: countFor("alert") },
    { id: "network", label: "Network", count: countFor("network") },
    { id: "message", label: "Messages", count: countFor("message") },
    { id: "verification", label: "Verification", count: countFor("verification") },
    { id: "work", label: "Work", count: countFor("work") },
  ];
  // Unread and All always show; a category appears once it holds something.
  const visibleFilters = filters.filter(
    (item) => item.id === "all" || item.id === "unread" || item.id === filter || (item.count ?? 0) > 0,
  );

  return (
    <div className="w-full min-w-0">
      <div
        className="-mx-4 mb-3 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label="Filter notifications"
      >
        <div className="flex min-w-max items-center gap-1.5 sm:min-w-0 sm:flex-wrap">
          {visibleFilters.map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(item.id)}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none sm:min-h-9 sm:px-3",
                  active
                    ? "border-foreground bg-foreground font-medium text-white"
                    : "border-border bg-white text-text-secondary hover:border-border-strong hover:text-foreground",
                )}
              >
                {item.label}
                {item.count ? (
                  <span className={cn("text-xs tabular-nums", active ? "text-white/75" : "text-muted-foreground")}>
                    {item.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
      <p className="sr-only" role="status">
        {shown.length} shown. {unread > 0 ? `${unread} unread.` : "All caught up."}
      </p>
      {shown.length === 0 ? (
        <EmptyState
          title={filter === "unread" ? "Nothing unread" : "Nothing in this filter"}
          body={
            filter === "unread"
              ? "You have opened every notification in this list."
              : "Other updates are still in the full list."
          }
          action={
            <button type="button" onClick={() => setFilter("all")} className={TEXT_LINK}>
              Show all notifications
            </button>
          }
        />
      ) : (
        groups.map((group) => (
          <Group key={group.key} id={group.key} title={group.title} rows={group.rows} start={start} showTime={hydrated} />
        ))
      )}
      <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
        Choose what reaches you in{" "}
        <Link href="/settings#notifications" className="font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none">
          notification preferences
        </Link>
        .
      </p>
    </div>
  );
}

function Group({
  id,
  title,
  rows,
  start,
  showTime,
}: Readonly<{
  id: string;
  title: string;
  rows: NotificationRow[];
  start: ReturnType<typeof useTransition>[1];
  /** False until the viewer's clock is known; the relative time is left out until then. */
  showTime: boolean;
}>) {
  if (rows.length === 0) return null;
  return (
    <section className="mb-5" aria-labelledby={`notifications-${id}`}>
      <h2
        id={`notifications-${id}`}
        className="mb-2 flex items-baseline gap-2 text-lg font-semibold tracking-[-0.015em] text-foreground"
      >
        {title}
        <span className="text-[13px] font-normal tabular-nums text-muted-foreground">{rows.length}</span>
      </h2>
      <ul className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04),0_8px_24px_-16px_rgb(15_23_42/0.08)]">
        {rows.map((n) => {
          const kind = kindLabel(n.kind);
          const Icon = KIND_ICON[kind];
          const isUnread = !n.readAt;
          const when = showTime ? relativeTime(n.createdAt) : "";
          return (
            <li key={n.id} className="min-w-0">
              <Link
                href={n.href || "/notifications"}
                className={cn(
                  "group relative flex min-w-0 items-start gap-3 px-3.5 py-3 transition-colors duration-150 ease-out hover:bg-[color-mix(in_srgb,var(--brand)_3.5%,white)] focus-visible:bg-[color-mix(in_srgb,var(--brand)_3.5%,white)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none sm:gap-3.5 sm:px-4 sm:py-3.5",
                  isUnread && "bg-[color-mix(in_srgb,var(--brand)_2.5%,white)]",
                )}
                onClick={() => {
                  if (!n.readAt) {
                    start(async () => {
                      // Offline or a dropped request: the row simply stays unread. A throw here
                      // would reach the error boundary while the next page is opening.
                      await markNotificationRead(n.id).catch(() => undefined);
                    });
                  }
                }}
              >
                <span
                  className={cn(
                    "relative mt-0.5 grid size-10 shrink-0 place-items-center rounded-full border",
                    isUnread
                      ? "border-brand/20 bg-[color-mix(in_srgb,var(--brand)_8%,white)] text-brand"
                      : "border-border bg-surface-muted/70 text-muted-foreground",
                  )}
                  aria-hidden
                >
                  <Icon className="size-[18px]" strokeWidth={1.75} />
                  {isUnread ? (
                    <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-white bg-brand" />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block break-words text-[15px] leading-snug tracking-[-0.01em]",
                      isUnread ? "font-semibold text-foreground" : "font-medium text-text-secondary",
                    )}
                  >
                    {isUnread ? <span className="sr-only">Unread: </span> : null}
                    {n.title}
                  </span>
                  {n.body ? (
                    <span className="mt-0.5 line-clamp-2 block break-words text-sm leading-[1.45] text-text-secondary">{n.body}</span>
                  ) : null}
                  <span className="mt-1 block text-[13px] text-muted-foreground">
                    {kind}
                    {when ? ` · ${when}` : ""}
                  </span>
                </span>
                <ChevronRight
                  className="mt-2.5 size-4 shrink-0 text-muted-foreground/60 transition-[transform,color] duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-brand motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
                  aria-hidden
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Actionable notifications (feature messaging-actionable-notifications)                      */
/*                                                                                            */
/* Each row shows the member who caused it, with their photo (initials when there is none),  */
/* and can be answered where it stands: Accept or Ignore a connection request, Follow back a */
/* follower, and a named way into the place to act (Review an applicant, Reply, Respond to a */
/* project mention). Rows are grouped by India day with the server's clock, so the server     */
/* and the browser draw the same list. Every state comes from rows the server read.          */
/* ------------------------------------------------------------------------------------------ */

type ConnectionOutcome = "accepted" | "ignored";
type RespondAction = Extract<NotificationAction, { type: "respond-connection" }>;
type FollowAction = Extract<NotificationAction, { type: "follow" }>;

const NETWORK_ERROR = "Could not reach IDENTITI. Check your connection and try again.";

const KIND_ICONS: Readonly<Record<string, LucideIcon>> = {
  connection: Handshake,
  follow: UserPlus,
  message: MessageCircle,
  enquiry: MessageCircle,
  application: Briefcase,
  comment: MessageSquare,
  reaction: ThumbsUp,
  recommendation: Quote,
  recommendation_request: PenLine,
  endorsement: Award,
  mention: FolderKanban,
  organisation: FolderKanban,
  org_invite: Building2,
  invite: Building2,
  journal: NotebookPen,
  verification: ShieldCheck,
  admin: ShieldCheck,
  operator: Flag,
  opening_alert: BellRing,
};

const FILTER_LABELS: ReadonlyArray<{ id: NotificationFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "opportunity", label: "Applications" },
  { id: "alert", label: "Job alerts" },
  { id: "network", label: "Network" },
  { id: "message", label: "Messages" },
  { id: "verification", label: "Verification" },
  { id: "work", label: "Work" },
];

export function ActionableNotificationsView({
  items,
  now,
  initialFilter = "all",
}: Readonly<{
  items: InboxNotification[];
  /** The server's clock for this render (ms). Times and day groups are worked out from it. */
  now: number;
  initialFilter?: NotificationFilter;
}>) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [filter, setFilter] = useState<NotificationFilter>(initialFilter);
  // Rows read here since the page loaded, before the server's copy catches up.
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(() => new Set());
  // Answers given here, by the other person's id, so every row about them agrees.
  const [connectionOutcome, setConnectionOutcome] = useState<Readonly<Record<string, ConnectionOutcome>>>({});
  const [followOverride, setFollowOverride] = useState<Readonly<Record<string, boolean>>>({});
  const [busy, setBusy] = useState<ReadonlySet<string>>(() => new Set());
  const rowLinks = useRef(new Map<string, HTMLAnchorElement>());
  // The row whose buttons just went away: focus moves to its link instead of the page body.
  const focusAfter = useRef<string | null>(null);

  useEffect(() => {
    const rowId = focusAfter.current;
    if (!rowId) return;
    focusAfter.current = null;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    rowLinks.current.get(rowId)?.focus({ preventScroll: true });
  }, [connectionOutcome, followOverride]);

  const isUnread = (item: InboxNotification) => !item.readAt && !readIds.has(item.id);
  const inFilter = (item: InboxNotification, id: NotificationFilter) =>
    notificationMatches({ kind: item.kind, readAt: isUnread(item) ? null : "read" }, id);

  function setBusyKey(key: string, on: boolean) {
    setBusy((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  /** Marks the row read here at once, and on the server in the background. */
  function markRead(item: InboxNotification) {
    if (!isUnread(item)) return;
    setReadIds((prev) => new Set(prev).add(item.id));
    startTransition(async () => {
      // Offline: the row comes back unread on the next visit, which is the truth.
      await markNotificationRead(item.id).catch(() => undefined);
    });
  }

  function chooseFilter(next: NotificationFilter) {
    setFilter(next);
    // Keep the choice in the address, so Back from a row returns to the same list.
    const url = new URL(window.location.href);
    if (next === "all") url.searchParams.delete("filter");
    else url.searchParams.set("filter", next);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }

  function respond(item: InboxNotification, action: RespondAction, decision: ConnectionOutcome) {
    const key = `connection:${action.personId}`;
    if (busy.has(key)) return;
    setBusyKey(key, true);
    startTransition(async () => {
      try {
        const result =
          decision === "accepted" ? await acceptConnection(action.connectionId) : await declineConnection(action.connectionId);
        if (!result.ok) {
          toast.error(result.error);
          // Withdrawn or answered elsewhere: show the row as it now stands.
          router.refresh();
          return;
        }
        focusAfter.current = item.id;
        setConnectionOutcome((prev) => ({ ...prev, [action.personId]: decision }));
        if (decision === "accepted") {
          toast.success(`You and ${action.personName} are connected`);
        } else {
          toast(`Request from ${action.personName} ignored`, { description: "They are not notified." });
        }
        markRead(item);
      } catch {
        toast.error(NETWORK_ERROR);
      } finally {
        setBusyKey(key, false);
      }
    });
  }

  function follow(item: InboxNotification, action: FollowAction, next: boolean) {
    const key = `follow:${action.personId}`;
    if (busy.has(key)) return;
    setBusyKey(key, true);
    startTransition(async () => {
      try {
        // toggleFollowPerson takes the current state: true unfollows, false follows.
        const result = await toggleFollowPerson(action.personId, !next);
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        if (next) focusAfter.current = item.id;
        setFollowOverride((prev) => ({ ...prev, [action.personId]: next }));
        if (next) {
          toast.success(`You now follow ${action.personName}`, {
            action: { label: "Undo", onClick: () => follow(item, action, false) },
          });
          markRead(item);
        } else {
          toast(`You no longer follow ${action.personName}`);
        }
      } catch {
        toast.error(NETWORK_ERROR);
      } finally {
        setBusyKey(key, false);
      }
    });
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title="No notifications yet"
        body="Connection requests, follows, messages, applications and check results land here as they happen. Nothing has reached this account so far."
        action={
          <>
            <Link href="/professionals" className={TEXT_LINK}>
              Find people to follow
            </Link>
            <Link href="/settings#notifications" className={TEXT_LINK}>
              Notification preferences
            </Link>
          </>
        }
      />
    );
  }

  const unread = items.filter(isUnread).length;
  const shown = items.filter((item) => inFilter(item, filter));
  const groups = groupNotificationsByIndiaDay(shown, now);
  // All and Unread always show; a group appears once it holds something (or is the one chosen).
  const chips = FILTER_LABELS.map((chip) => ({
    ...chip,
    count: chip.id === "all" ? null : chip.id === "unread" ? unread : items.filter((item) => inFilter(item, chip.id)).length,
  })).filter((chip) => chip.id === "all" || chip.id === "unread" || chip.id === filter || (chip.count ?? 0) > 0);

  return (
    <div className="min-w-0">
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 mb-3 border-b border-border/70 bg-background/95 backdrop-blur-md supports-[backdrop-filter]:bg-background/85 md:mx-0">
        <div
          className="overflow-x-auto px-4 py-2 [scrollbar-width:none] md:px-0 [&::-webkit-scrollbar]:hidden"
          role="group"
          aria-label="Filter notifications"
        >
          <div className="flex min-w-max items-center gap-1.5 md:min-w-0 md:flex-wrap">
            {chips.map((chip) => {
              const active = filter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => chooseFilter(chip.id)}
                  className={cn(
                    "pressable inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:min-h-9 sm:px-3",
                    active
                      ? "border-foreground bg-foreground font-medium text-white"
                      : "border-border bg-white text-text-secondary hover:border-border-strong hover:text-foreground",
                  )}
                >
                  {chip.label}
                  {chip.count ? (
                    <span
                      className={cn(
                        "text-xs tabular-nums",
                        active ? "text-white/75" : chip.id === "unread" ? "font-semibold text-brand" : "text-muted-foreground",
                      )}
                    >
                      {chip.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {`${shown.length} shown. ${unread > 0 ? `${unread} unread.` : "All caught up."}`}
      </p>

      {shown.length === 0 ? (
        <EmptyState
          title={filter === "unread" ? "Nothing unread" : "Nothing in this filter"}
          body={filter === "unread" ? "You have opened every notification in this list." : "Other updates are still in the full list."}
          action={
            <button type="button" onClick={() => chooseFilter("all")} className={TEXT_LINK}>
              Show all notifications
            </button>
          }
        />
      ) : (
        groups.map((group) => (
          <section key={group.key} className="mb-5" aria-labelledby={`notifications-${group.key}`}>
            <h2
              id={`notifications-${group.key}`}
              className="mb-2 flex items-baseline gap-2 px-0.5 text-sm font-semibold tracking-[-0.01em] text-foreground"
            >
              {group.title}
              <span className="text-[13px] font-normal tabular-nums text-muted-foreground">{group.rows.length}</span>
            </h2>
            <ul className="surface-card divide-y divide-border/70 overflow-hidden">
              {group.rows.map((item) => (
                <InboxRow
                  key={item.id}
                  item={item}
                  now={now}
                  unread={isUnread(item)}
                  connectionOutcome={item.actor ? connectionOutcome[item.actor.id] : undefined}
                  followingOverride={item.actor ? followOverride[item.actor.id] : undefined}
                  busy={item.actor ? busy.has(`connection:${item.actor.id}`) || busy.has(`follow:${item.actor.id}`) : false}
                  linkRef={(element) => {
                    if (element) rowLinks.current.set(item.id, element);
                    else rowLinks.current.delete(item.id);
                  }}
                  onOpen={() => markRead(item)}
                  onRespond={(action, decision) => respond(item, action, decision)}
                  onFollow={(action) => follow(item, action, true)}
                />
              ))}
            </ul>
          </section>
        ))
      )}

      <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
        Choose what reaches you in{" "}
        <Link
          href="/settings#notifications"
          className="font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
        >
          notification preferences
        </Link>
        .
      </p>
    </div>
  );
}

type RowControls = {
  /** A settled state, shown quietly at the end of the meta line. */
  status: string | null;
  buttons: { kind: "respond"; action: RespondAction } | { kind: "follow"; action: FollowAction } | null;
  /** The named way in for link rows (Review, Reply, Respond...). */
  verb: string | null;
};

/**
 * What a row offers now. An answer given on this page wins over the state the page loaded
 * with, and only request rows take a connection answer.
 */
function rowControls(
  item: InboxNotification,
  connectionOutcome: ConnectionOutcome | undefined,
  followingOverride: boolean | undefined,
): RowControls {
  const action = item.action;
  if (item.isRequest && item.actor) {
    if (connectionOutcome) return { status: connectionOutcome === "accepted" ? "Connected" : "Request ignored", buttons: null, verb: null };
    if (action?.type === "respond-connection") return { status: null, buttons: { kind: "respond", action }, verb: null };
    if (action?.type === "connected") return { status: "Connected", buttons: null, verb: null };
  }
  if (action?.type === "follow") {
    const following = followingOverride ?? action.following;
    return following
      ? { status: "Following", buttons: null, verb: null }
      : { status: null, buttons: { kind: "follow", action }, verb: null };
  }
  return { status: null, buttons: null, verb: action?.type === "link" ? action.label : null };
}

function InboxRow({
  item,
  now,
  unread,
  connectionOutcome,
  followingOverride,
  busy,
  linkRef,
  onOpen,
  onRespond,
  onFollow,
}: Readonly<{
  item: InboxNotification;
  now: number;
  unread: boolean;
  /** An answer given on this page to a request from this row's person. */
  connectionOutcome: ConnectionOutcome | undefined;
  /** A follow or unfollow done on this page for this row's person. */
  followingOverride: boolean | undefined;
  busy: boolean;
  linkRef: (element: HTMLAnchorElement | null) => void;
  onOpen: () => void;
  onRespond: (action: RespondAction, decision: ConnectionOutcome) => void;
  onFollow: (action: FollowAction) => void;
}>) {
  const { status, buttons, verb } = rowControls(item, connectionOutcome, followingOverride);
  const headline = <RowHeadline item={item} unread={unread} verb={verb} />;
  return (
    <li
      className={cn(
        "group relative min-w-0 transition-colors duration-150 ease-out motion-reduce:transition-none",
        unread ? "bg-[color-mix(in_srgb,var(--brand)_3.5%,white)]" : "bg-white",
        item.target && "hover:bg-[color-mix(in_srgb,var(--brand)_5%,white)]",
      )}
    >
      {unread ? (
        <span aria-hidden className="absolute left-[5px] top-8 size-2 rounded-full bg-brand sm:left-[7px] sm:top-[34px]" />
      ) : null}
      <div className="flex min-w-0 gap-3 px-4 py-3 sm:gap-3.5 sm:px-5 sm:py-3.5">
        <RowMark item={item} unread={unread} />
        <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
          <div className="min-w-0 flex-1">
            <p className="break-words text-[15px] leading-[1.4] tracking-[-0.01em] text-pretty">
              {item.target ? (
                <Link
                  ref={linkRef}
                  href={item.target}
                  onClick={onOpen}
                  className="rounded-sm outline-none after:absolute after:inset-0 after:content-[''] focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
                >
                  {headline}
                </Link>
              ) : (
                headline
              )}
            </p>
            {item.body ? (
              <p className="mt-0.5 line-clamp-2 break-words text-sm leading-[1.45] text-text-secondary">
                {item.quoted ? `\u201c${item.body}\u201d` : item.body}
              </p>
            ) : null}
            <RowMeta item={item} now={now}>
              <RowCue status={status} verb={verb} chevron={Boolean(item.target) && !buttons} />
            </RowMeta>
          </div>
          {buttons?.kind === "respond" ? <RespondButtons action={buttons.action} busy={busy} onRespond={onRespond} /> : null}
          {buttons?.kind === "follow" ? <FollowBackButton action={buttons.action} busy={busy} onFollow={onFollow} /> : null}
        </div>
      </div>
    </li>
  );
}

/** The headline: the person's name in semibold, the rest heavier while unread. */
function RowHeadline({ item, unread, verb }: Readonly<{ item: InboxNotification; unread: boolean; verb: string | null }>) {
  const hasStrong = item.headline.some((part) => part.strong);
  const plainTone = unread ? "text-foreground" : "text-text-secondary";
  // A title with no name in it carries the unread weight itself.
  const plainWeight = hasStrong ? "" : unread ? "font-semibold" : "font-medium";
  return (
    <>
      {unread ? <span className="sr-only">Unread: </span> : null}
      {/* A block of its own so the title's text-pretty applies: Chromium skips it when absolute boxes follow the text (the sr-only verb, the link's overlay). */}
      <span className="block">
        {item.headline.map((part, index) => (
          <span key={index} className={part.strong ? "font-semibold text-foreground" : cn(plainWeight, plainTone)}>
            {part.text}
          </span>
        ))}
      </span>
      {verb ? <span className="sr-only">{`. ${verb}`}</span> : null}
    </>
  );
}

/** Name (when the headline lacks it), time, Demo label, and the row's cue at the end. */
function RowMeta({ item, now, children }: Readonly<{ item: InboxNotification; now: number; children: ReactNode }>) {
  const when = notificationTimeLabel(item.createdAt, now);
  const exact = notificationExactTime(item.createdAt);
  return (
    <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] leading-5 text-muted-foreground">
      {item.metaName ? <span className="font-medium text-text-secondary">{item.metaName}</span> : null}
      {item.metaName && when ? <span aria-hidden>·</span> : null}
      {when ? (
        <time dateTime={item.createdAt} title={exact ?? undefined}>
          {when}
        </time>
      ) : null}
      {item.actor ? <DemoBadge id={item.actor.id} /> : null}
      <span className="sr-only">{`. ${NOTIFICATION_GROUP_LABEL[notificationGroup(item.kind)]}`}</span>
      {children}
    </p>
  );
}

/** A settled state, the named way in, or a plain chevron for a row that only opens. */
function RowCue({ status, verb, chevron }: Readonly<{ status: string | null; verb: string | null; chevron: boolean }>) {
  if (status) {
    return (
      <span className="ml-auto inline-flex items-center gap-1 font-medium text-text-secondary">
        <Check className="size-3.5 text-muted-foreground" aria-hidden />
        {status}
      </span>
    );
  }
  if (verb) {
    return (
      <span aria-hidden className="ml-auto inline-flex items-center gap-0.5 font-semibold text-brand">
        {verb}
        <ChevronRight className="size-3.5 transition-transform duration-150 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" />
      </span>
    );
  }
  if (!chevron) return null;
  return (
    <ChevronRight
      aria-hidden
      className="ml-auto size-4 text-muted-foreground/60 transition-[transform,color] duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-brand motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
    />
  );
}

function RespondButtons({
  action,
  busy,
  onRespond,
}: Readonly<{ action: RespondAction; busy: boolean; onRespond: (action: RespondAction, decision: ConnectionOutcome) => void }>) {
  return (
    <div className="relative z-10 mt-2.5 flex flex-wrap gap-2 sm:mt-0 sm:shrink-0">
      <Button
        type="button"
        size="touch"
        aria-disabled={busy || undefined}
        aria-busy={busy || undefined}
        aria-label={`Accept connection request from ${action.personName}`}
        onClick={() => {
          if (!busy) onRespond(action, "accepted");
        }}
      >
        <Check aria-hidden />
        Accept
      </Button>
      <Button
        type="button"
        size="touch"
        variant="outline"
        aria-disabled={busy || undefined}
        aria-label={`Ignore connection request from ${action.personName}`}
        onClick={() => {
          if (!busy) onRespond(action, "ignored");
        }}
      >
        Ignore
      </Button>
    </div>
  );
}

function FollowBackButton({
  action,
  busy,
  onFollow,
}: Readonly<{ action: FollowAction; busy: boolean; onFollow: (action: FollowAction) => void }>) {
  return (
    <div className="relative z-10 mt-2.5 flex sm:mt-0 sm:shrink-0">
      <Button
        type="button"
        size="touch"
        variant="soft"
        aria-disabled={busy || undefined}
        aria-busy={busy || undefined}
        aria-label={`Follow back ${action.personName}`}
        onClick={() => {
          if (!busy) onFollow(action);
        }}
      >
        <UserPlus aria-hidden />
        Follow back
      </Button>
    </div>
  );
}

/** The person's photo (initials when there is none) with the kind as a small badge, or the kind alone. */
function RowMark({ item, unread }: Readonly<{ item: InboxNotification; unread: boolean }>) {
  // A direct read of the module-level map, so the icon is a static component, never one made during render.
  const Icon = KIND_ICONS[item.kind] ?? Bell;
  const actor = item.actor;
  if (actor && (actor.avatarPath || actor.named)) {
    return (
      <span className="relative mt-0.5 size-11 shrink-0" aria-hidden>
        {/* No initials for an account without a name: "A new member" is our wording, not theirs. */}
        <InitialsAvatar
          initials={actor.named ? initialsFromName(actor.name) : ""}
          hue={hueFromId(actor.id)}
          size={44}
          src={actor.avatarPath}
          loading="lazy"
        />
        <span className="absolute -bottom-0.5 -right-0.5 grid size-[18px] place-items-center rounded-full border border-border bg-white text-brand shadow-[var(--shadow-xs)]">
          <Icon className="size-2.5" strokeWidth={2.5} />
        </span>
      </span>
    );
  }
  return (
    <span
      className={cn(
        "mt-0.5 grid size-11 shrink-0 place-items-center rounded-full border",
        unread
          ? "border-brand/20 bg-[color-mix(in_srgb,var(--brand)_8%,white)] text-brand"
          : "border-border bg-surface-muted/70 text-muted-foreground",
      )}
      aria-hidden
    >
      <Icon className="size-[19px]" strokeWidth={1.75} />
    </span>
  );
}
