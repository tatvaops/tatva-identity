"use server";

/**
 * The newest notifications for the desktop bell preview, read when the member opens it.
 * Same rows, people and Demo labels as /notifications (loadNotificationInbox, the member's own
 * client, so Row Level Security applies). Nothing comes back for a visitor, while the preview
 * is switched off, or when the read fails: the preview then says so instead of drawing an
 * empty list.
 */
import { loadNotificationInbox } from "@/app/(network)/notifications/notification-data";
import { BELL_PREVIEW_FEATURE, MEMBER_NAV_FEATURE } from "@/components/layout/shell-nav";
import { getAuthContext } from "@/lib/data/query";
import type { InboxNotification } from "@/lib/domain/notification-inbox";
import { isFeatureEnabled } from "@/lib/features/flags";

export type BellPreview =
  | Readonly<{
      ok: true;
      /** The newest rows, at most eight. */
      items: InboxNotification[];
      /** Unread rows among the newest the inbox page lists. */
      unread: number;
      /** The server's clock (ms), so times read the same as on the page. */
      now: number;
    }>
  | Readonly<{ ok: false }>;

export async function loadBellPreview(): Promise<BellPreview> {
  const [session, navOn, previewOn] = await Promise.all([
    getAuthContext(),
    isFeatureEnabled(MEMBER_NAV_FEATURE),
    isFeatureEnabled(BELL_PREVIEW_FEATURE),
  ]);
  if (!session.userId || !navOn || !previewOn) return { ok: false };
  const inbox = await loadNotificationInbox(session.userId);
  if (!inbox.meta.configured || inbox.meta.error) return { ok: false };
  return {
    ok: true,
    items: inbox.data.slice(0, 8),
    unread: inbox.data.filter((item) => !item.readAt).length,
    now: Date.now(),
  };
}
