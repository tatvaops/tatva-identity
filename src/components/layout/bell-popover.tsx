"use client";

/**
 * Feature messaging-bell-preview (inside discovery-member-nav): the desktop bell opens the
 * newest notifications in place. Nothing is read until it opens; each opening refreshes the
 * rows. Rows are the same as /notifications (people, Demo labels, where each leads), and
 * "See all" opens the full page for answering requests in place.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type ReactNode } from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { toast } from "sonner";
import { Bell, BellRing, Briefcase, ChevronRight, Hammer, MessageCircle, RotateCcw, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { InitialsAvatar } from "@/components/identity/visuals";
import { loadBellPreview } from "@/components/layout/bell-data";
import { unreadSuffix } from "@/components/layout/shell-nav";
import { CountBadge, HEADER_TAB, HEADER_TAB_IDLE, HEADER_TAB_LABEL } from "@/components/layout/shell-parts";
import { notificationTimeLabel } from "@/features/messaging/notification-groups";
import { markAllNotificationsRead, markNotificationRead } from "@/lib/actions/growth";
import { isAlertKind, notificationBucket, type InboxNotification, type NotificationBucket } from "@/lib/domain/notification-inbox";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";

type Loaded = Readonly<{ items: InboxNotification[]; unread: number; now: number }>;

type BellState =
  | Readonly<{ status: "idle" }>
  | Readonly<{ status: "loading"; last: Loaded | null }>
  | Readonly<{ status: "ready"; data: Loaded }>
  | Readonly<{ status: "failed"; last: Loaded | null }>;

/** Rows read here since the session's count was taken; a new count starts afresh. */
type ReadHere = Readonly<{ base: number; ids: ReadonlySet<string>; all: boolean }>;

const NETWORK_ERROR = "Could not reach IDENTITI. Check your connection and try again.";

const BUCKET_ICON: Readonly<Record<NotificationBucket, LucideIcon>> = {
  message: MessageCircle,
  network: Users,
  opportunity: Briefcase,
  verification: ShieldCheck,
  work: Hammer,
  update: Bell,
};

function lastLoaded(state: BellState): Loaded | null {
  if (state.status === "ready") return state.data;
  if (state.status === "idle") return null;
  return state.last;
}

export function BellPopover({ count, label }: Readonly<{ count: number; label: string }>) {
  const router = useRouter();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<BellState>({ status: "idle" });
  const [readHere, setReadHere] = useState<ReadHere>(() => ({ base: count, ids: new Set(), all: false }));
  const [, startLoad] = useTransition();
  const [markingAll, startMarkAll] = useTransition();
  const request = useRef(0);

  const current: ReadHere = readHere.base === count ? readHere : { base: count, ids: new Set(), all: false };
  const shownCount = current.all ? 0 : Math.max(0, count - current.ids.size);
  const data = lastLoaded(state);
  const isUnread = (item: InboxNotification) => !item.readAt && !current.all && !current.ids.has(item.id);
  const unreadLeft = data && !current.all ? Math.max(0, data.unread - data.items.filter((item) => current.ids.has(item.id)).length) : 0;

  function load() {
    const id = ++request.current;
    setState((prev) => ({ status: "loading", last: lastLoaded(prev) }));
    startLoad(async () => {
      try {
        const result = await loadBellPreview();
        if (id !== request.current) return;
        if (result.ok) setState({ status: "ready", data: { items: result.items, unread: result.unread, now: result.now } });
        else setState((prev) => ({ status: "failed", last: lastLoaded(prev) }));
      } catch {
        if (id !== request.current) return;
        setState((prev) => ({ status: "failed", last: lastLoaded(prev) }));
      }
    });
  }

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) load();
  }

  /** Opening a row marks it read here at once and on the server in the background. */
  function openRow(item: InboxNotification) {
    setOpen(false);
    if (!isUnread(item)) return;
    setReadHere(() => ({ ...current, ids: new Set(current.ids).add(item.id) }));
    // Offline: the row comes back unread on the next visit, which is the truth.
    void markNotificationRead(item.id).catch(() => undefined);
  }

  function markAll() {
    startMarkAll(async () => {
      try {
        const result = await markAllNotificationsRead();
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        setReadHere({ base: count, ids: new Set(), all: true });
        router.refresh();
      } catch {
        toast.error(NETWORK_ERROR);
      }
    });
  }

  let body: ReactNode;
  if (data && data.items.length > 0) {
    body = (
      <ul className="divide-y divide-border/70">
        {data.items.map((item) => (
          <BellRow key={item.id} item={item} now={data.now} unread={isUnread(item)} onOpen={() => openRow(item)} />
        ))}
      </ul>
    );
  } else if (data) {
    body = (
      <div className="px-5 py-8 text-center">
        <p className="text-sm font-semibold text-foreground">No notifications yet</p>
        <p className="mx-auto mt-1 max-w-[17rem] text-[13px] leading-5 text-muted-foreground">
          Connection requests, messages, applications and check results land here as they happen.
        </p>
      </div>
    );
  } else if (state.status === "failed") {
    body = (
      <div className="px-5 py-7 text-center" role="alert">
        <p className="text-sm font-semibold text-foreground">Notifications didn&apos;t load</p>
        <p className="mx-auto mt-1 max-w-[17rem] text-[13px] leading-5 text-muted-foreground">
          Check your connection and try again, or open the full list.
        </p>
        <button
          type="button"
          onClick={load}
          className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-sm font-medium text-foreground transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          Try again
        </button>
      </div>
    );
  } else {
    body = <BellSkeleton />;
  }

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <PopoverPrimitive.Trigger asChild>
        <button type="button" className={cn(HEADER_TAB, HEADER_TAB_IDLE)}>
          <span className="relative grid size-6 place-items-center">
            <Bell className="size-[22px]" strokeWidth={1.75} aria-hidden />
            <CountBadge count={shownCount} className="-right-2.5 -top-1.5" />
          </span>
          <span className={HEADER_TAB_LABEL}>{label}</span>
          <span className="sr-only">{unreadSuffix(shownCount)}</span>
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="end"
          sideOffset={6}
          collisionPadding={12}
          aria-labelledby={titleId}
          className={cn(
            "z-50 flex max-h-[min(34rem,var(--radix-popover-content-available-height))] w-[380px] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-xl border border-border bg-white text-foreground shadow-[var(--shadow-float)] outline-none",
            "origin-[var(--radix-popover-content-transform-origin)] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.98] data-[state=open]:duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:duration-100 motion-reduce:animate-none",
          )}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-2.5">
            <h2 id={titleId} className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">
              Notifications
            </h2>
            {unreadLeft > 0 ? (
              <button
                type="button"
                onClick={markAll}
                disabled={markingAll}
                aria-busy={markingAll || undefined}
                className="-mr-1.5 inline-flex min-h-8 items-center rounded-md px-1.5 text-[13px] font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              >
                {markingAll ? "Marking…" : "Mark all read"}
              </button>
            ) : null}
          </div>
          <div
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
            aria-busy={state.status === "loading" || undefined}
          >
            {state.status === "failed" && data ? (
              // A refresh failed after an earlier read: keep those rows, and say they may be old.
              <div role="status" className="flex items-center justify-between gap-3 border-b border-border bg-surface-muted/60 px-4 py-1.5 text-[13px] leading-5 text-text-secondary">
                <span className="min-w-0">Couldn&apos;t refresh. These are from earlier.</span>
                <button
                  type="button"
                  onClick={load}
                  className="-mr-1.5 inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md px-1.5 font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  Try again
                </button>
              </div>
            ) : null}
            {body}
          </div>
          <div className="shrink-0 border-t border-border p-1.5">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="flex min-h-10 items-center justify-center gap-1 rounded-lg text-sm font-semibold text-brand transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_6%,white)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              See all notifications
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

function BellRow({
  item,
  now,
  unread,
  onOpen,
}: Readonly<{ item: InboxNotification; now: number; unread: boolean; onOpen: () => void }>) {
  const when = notificationTimeLabel(item.createdAt, now);
  return (
    <li>
      <Link
        href={item.target ?? "/notifications"}
        onClick={onOpen}
        className={cn(
          "flex min-w-0 items-start gap-3 px-4 py-3 outline-none transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--brand)_5%,white)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none",
          unread && "bg-[color-mix(in_srgb,var(--brand)_3.5%,white)]",
        )}
      >
        <BellMark item={item} unread={unread} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 block break-words text-sm leading-5 tracking-[-0.005em]">
            {unread ? <span className="sr-only">Unread: </span> : null}
            {item.headline.map((part, index) => (
              // A row's headline parts never change order, so the position is a stable key.
              <span key={index} className={headlineTone(Boolean(part.strong), unread)}>
                {part.text}
              </span>
            ))}
          </span>
          <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs leading-4 text-muted-foreground">
            {when ? <time dateTime={item.createdAt}>{when}</time> : null}
            {item.actor ? <DemoBadge id={item.actor.id} /> : null}
          </span>
        </span>
        {unread ? <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" /> : null}
      </Link>
    </li>
  );
}

/** The person's name in semibold; the rest darker while the row is unread. */
function headlineTone(strong: boolean, unread: boolean): string {
  if (strong) return "font-semibold text-foreground";
  return unread ? "text-foreground" : "text-text-secondary";
}

/** The person's photo (initials when there is none), or the kind of update. */
function BellMark({ item, unread }: Readonly<{ item: InboxNotification; unread: boolean }>) {
  const actor = item.actor;
  if (actor && (actor.avatarPath || actor.named)) {
    return (
      <span className="mt-0.5 shrink-0" aria-hidden>
        <InitialsAvatar
          initials={actor.named ? initialsFromName(actor.name) : ""}
          hue={hueFromId(actor.id)}
          size={36}
          src={actor.avatarPath}
          loading="lazy"
        />
      </span>
    );
  }
  // A job alert gets its own bell, as on the Notifications page; the rest use their bucket's icon.
  const Icon = isAlertKind(item.kind) ? BellRing : BUCKET_ICON[notificationBucket(item.kind)];
  return (
    <span
      aria-hidden
      className={cn(
        "mt-0.5 grid size-9 shrink-0 place-items-center rounded-full border",
        unread ? "border-brand/20 bg-[color-mix(in_srgb,var(--brand)_8%,white)] text-brand" : "border-border bg-surface-muted/70 text-muted-foreground",
      )}
    >
      <Icon className="size-4" strokeWidth={1.75} />
    </span>
  );
}

function BellSkeleton() {
  return (
    <ul aria-label="Loading notifications" className="divide-y divide-border/70">
      {[0, 1, 2, 3].map((row) => (
        <li key={row} className="flex items-start gap-3 px-4 py-3">
          <span className="skeleton-shimmer block size-9 shrink-0 rounded-full" />
          <span className="min-w-0 flex-1 space-y-2 pt-1">
            <span className="skeleton-shimmer block h-3 w-[85%] rounded" />
            <span className="skeleton-shimmer block h-3 w-[55%] rounded" />
          </span>
        </li>
      ))}
    </ul>
  );
}
