import { Bell } from "lucide-react";
import { QueryNotice } from "@/components/states/empty-state";
import { ActionableNotificationsView, NotificationsView } from "@/features/messaging/notifications-view";
import { MarkAllReadButton } from "@/features/messaging/mark-all-read";
import { Count, SignInGate, UtilityHead, plural } from "@/features/search/utility-kit";
import { getAuthContext } from "@/lib/data/query";
import { listNotifications } from "@/lib/data/network";
import { parseNotificationFilter } from "@/lib/domain/notification-inbox";
import { isFeatureEnabled } from "@/lib/features/flags";
import { loadNotificationInbox } from "./notification-data";

/** Rows show the person behind them and can be answered in place. Off: the plain list below. */
const ACTIONABLE_FEATURE = "messaging-actionable-notifications";

type SearchParams = Promise<{ filter?: string | string[] }>;

/**
 * The server's clock for this request, read once and handed to the list, so times and day
 * groups are worked out from the same instant on the server and at hydration.
 */
function requestClock(): number {
  return Date.now();
}

export default async function NotificationsPage({ searchParams }: Readonly<{ searchParams: SearchParams }>) {
  const [session, actionable] = await Promise.all([getAuthContext(), isFeatureEnabled(ACTIONABLE_FEATURE)]);
  // The proxy already sends signed-out visitors to sign-in; this is the page's own check.
  if (!session.userId) {
    return (
      <SignInGate
        eyebrow="Notifications"
        title="Your notifications"
        body="Updates about your passport, your applications and the people who reach out to you."
        next="/notifications"
        icon={Bell}
        points={[
          "Connection requests, follows and endorsements",
          "Status changes on jobs and gigs you applied to",
          "New messages and verification results",
        ]}
        browse={{ href: "/jobs", label: "Browse jobs" }}
      />
    );
  }
  if (actionable) return <ActionableNotifications viewerId={session.userId} searchParams={searchParams} />;
  return <PlainNotifications viewerId={session.userId} />;
}

/** Feature messaging-actionable-notifications: a compact app head over rows that can be answered in place. */
async function ActionableNotifications({ viewerId, searchParams }: Readonly<{ viewerId: string; searchParams: SearchParams }>) {
  const [inbox, params] = await Promise.all([loadNotificationInbox(viewerId), searchParams]);
  const failed = !inbox.meta.configured || Boolean(inbox.meta.error);
  const unread = inbox.data.filter((item) => !item.readAt).length;
  const total = inbox.data.length;
  const filter = parseNotificationFilter(Array.isArray(params.filter) ? params.filter[0] : params.filter);
  return (
    <div className="mx-auto w-full min-w-0 max-w-2xl">
      <header className="mb-3 flex min-w-0 items-end justify-between gap-3 sm:mb-4">
        <div className="min-w-0">
          <h1 className="type-display text-[1.625rem] text-foreground sm:text-[2rem]">Notifications</h1>
          {/* Counted from the rows below. A failed read shows no count at all, never a zero. */}
          {failed || total === 0 ? null : (
            <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
              {unread > 0 ? (
                <>
                  <span className="font-semibold tabular-nums text-foreground">{unread.toLocaleString("en-IN")}</span> unread
                </>
              ) : (
                "All caught up"
              )}
            </p>
          )}
        </div>
        {!failed && unread > 0 ? <MarkAllReadButton /> : null}
      </header>
      {failed ? (
        <QueryNotice configured={inbox.meta.configured} error={inbox.meta.error} variant="inline" />
      ) : (
        <ActionableNotificationsView items={inbox.data} now={requestClock()} initialFilter={filter} />
      )}
    </div>
  );
}

/** The list as it was before the switch: plain rows behind the utility masthead. */
async function PlainNotifications({ viewerId }: Readonly<{ viewerId: string }>) {
  const items = await listNotifications(viewerId);
  // A failed read is said as one, not drawn as an empty inbox with "0 unread".
  if (items.meta.error) {
    return (
      <div className="mx-auto w-full min-w-0 max-w-3xl">
        <UtilityHead
          eyebrow="Notifications"
          title="Your notifications"
          body="Follows, applications, messages and verification updates land here as they happen."
        />
        <QueryNotice configured={items.meta.configured} error={items.meta.error} variant="inline" />
      </div>
    );
  }
  const unread = items.data.filter((item) => !item.readAt).length;
  const total = items.data.length;
  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl">
      <UtilityHead
        eyebrow="Notifications"
        title="Your notifications"
        body={
          total === 0 ? (
            "Follows, applications, messages and verification updates land here as they happen."
          ) : unread > 0 ? (
            <>
              <Count value={unread} /> unread of <Count value={total} /> recent {plural(total, "update")}, newest first.
            </>
          ) : (
            <>
              All caught up. <Count value={total} /> recent {plural(total, "update")}, newest first.
            </>
          )
        }
        action={unread > 0 ? <MarkAllReadButton /> : null}
      />
      <NotificationsView items={items.data} />
    </div>
  );
}
