export const NOTIFICATION_FILTERS = ["all", "unread", "message", "network", "opportunity", "verification", "work"] as const;

export type NotificationFilter = (typeof NOTIFICATION_FILTERS)[number];

export function parseNotificationFilter(raw?: string | null): NotificationFilter {
  return (NOTIFICATION_FILTERS as readonly string[]).includes(raw ?? "") ? (raw as NotificationFilter) : "all";
}

function bucket(kind: string) {
  if (/message/i.test(kind)) return "message";
  if (/connect|follow|network|endors|recommend|org_invite/i.test(kind)) return "network";
  if (/job|gig|hire|quote|opportunit|application/i.test(kind)) return "opportunity";
  if (/verif|passport|kyc|identity/i.test(kind)) return "verification";
  if (/project|work|shift|ledger|comment|reaction/i.test(kind)) return "work";
  return "update";
}

export function notificationMatches(
  item: { kind: string; readAt: string | null },
  filter: NotificationFilter,
) {
  if (filter === "all") return true;
  if (filter === "unread") return !item.readAt;
  return bucket(item.kind) === filter;
}
