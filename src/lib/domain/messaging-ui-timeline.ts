/**
 * Pure helpers for the message thread timeline (feature key: messaging-thread-timeline).
 * Day separators, grouped consecutive bubbles, the "new messages" divider and
 * safe link detection. Everything here is derived from real message rows only.
 */

export type TimelineMessage = {
  id: string;
  senderId: string;
  body: string;
  readAt: string | null;
  createdAt: string;
};

export type TimelineItem<M extends TimelineMessage = TimelineMessage> =
  | { type: "day"; key: string; label: string; iso: string }
  | { type: "unread"; key: string; count: number }
  | { type: "message"; key: string; message: M; mine: boolean; firstInGroup: boolean; lastInGroup: boolean };

/** Messages from one sender this close together share one bubble group. */
export const GROUP_WINDOW_MS = 5 * 60 * 1000;

function parse(value: string): Date | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Local calendar day, e.g. "2026-12-14". Invalid dates fall into one "unknown" bucket. */
export function dayKey(value: string): string {
  const date = parse(value);
  if (!date) return "unknown";
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** "Today", "Yesterday", a weekday within the last week, else a short date. */
export function dayLabel(value: string, now: Date = new Date()): string {
  const date = parse(value);
  if (!date) return "Earlier";
  const diffDays = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays > 1 && diffDays < 7) return date.toLocaleDateString("en-GB", { weekday: "long" });
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

/**
 * "9:41 am", "11:25 pm": the 12-hour clock notifications use, in the viewer's zone. Written
 * by hand rather than with Intl, so every browser and ICU version gives the same text.
 */
export function localClock(date: Date): string {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${((hours + 11) % 12) + 1}:${minutes} ${hours < 12 ? "am" : "pm"}`;
}

/** Clock time for a bubble, e.g. "9:41 am". */
export function clockTime(value: string): string {
  const date = parse(value);
  return date ? localClock(date) : "";
}

/** Full timestamp for hover / focus, e.g. "Monday 14 December 2026 at 9:41 am". */
export function exactTimestamp(value: string): string {
  const date = parse(value);
  if (!date) return "";
  const day = date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return `${day} at ${clockTime(value)}`;
}

export type UnreadBoundary = { firstUnreadId: string; count: number };

/**
 * Where the "new messages" divider belongs right now: the first message from
 * someone else that is still unread, and how many such messages follow. Callers
 * snapshot this when a thread opens, because opening it marks everything read.
 */
export function unreadBoundary(messages: readonly TimelineMessage[], selfId: string): UnreadBoundary | null {
  const first = messages.findIndex((m) => m.senderId !== selfId && m.readAt === null);
  if (first < 0) return null;
  const count = messages.filter((m, i) => i >= first && m.senderId !== selfId && m.readAt === null).length;
  return { firstUnreadId: messages[first].id, count };
}

/**
 * Flatten messages into day separators, an optional unread divider (before the
 * first message from someone else that was unread when the page loaded) and
 * message rows flagged with their position in a same-sender group.
 */
export function buildTimeline<M extends TimelineMessage>(
  messages: readonly M[],
  selfId: string,
  options: {
    now?: Date;
    groupWindowMs?: number;
    showUnread?: boolean;
    showDays?: boolean;
    /** Boundary captured when the thread opened; when given (even null) it replaces the live readAt lookup. */
    unread?: UnreadBoundary | null;
  } = {},
): TimelineItem<M>[] {
  const now = options.now ?? new Date();
  const windowMs = options.groupWindowMs ?? GROUP_WINDOW_MS;
  const showUnread = options.showUnread ?? true;
  // Day boundaries depend on the viewer's time zone; callers skip them until it is known.
  const showDays = options.showDays ?? true;
  const dayOf = (value: string) => (showDays ? dayKey(value) : "all");
  const boundary = !showUnread ? null : options.unread !== undefined ? options.unread : unreadBoundary(messages, selfId);
  const firstUnreadIndex = boundary ? messages.findIndex((m) => m.id === boundary.firstUnreadId) : -1;
  const unreadCount = firstUnreadIndex >= 0 && boundary ? boundary.count : 0;

  const items: TimelineItem<M>[] = [];
  let lastDay: string | null = null;
  messages.forEach((message, index) => {
    const day = dayOf(message.createdAt);
    const newDay = day !== lastDay;
    if (newDay && showDays) {
      items.push({ type: "day", key: `day-${day}-${index}`, label: dayLabel(message.createdAt, now), iso: message.createdAt });
      lastDay = day;
    }
    const isUnreadStart = index === firstUnreadIndex;
    if (isUnreadStart) items.push({ type: "unread", key: `unread-${message.id}`, count: unreadCount });

    const prev = messages[index - 1];
    const next = messages[index + 1];
    const joinsPrev =
      (!newDay || !showDays) && index > 0 && !isUnreadStart && prev !== undefined && sameGroup(prev, message, windowMs);
    const joinsNext =
      next !== undefined &&
      dayOf(next.createdAt) === day &&
      index + 1 !== firstUnreadIndex &&
      sameGroup(message, next, windowMs);
    items.push({
      type: "message",
      key: message.id,
      message,
      mine: message.senderId === selfId,
      firstInGroup: !joinsPrev,
      lastInGroup: !joinsNext,
    });
  });
  return items;
}

function sameGroup(a: TimelineMessage, b: TimelineMessage, windowMs: number) {
  if (a.senderId !== b.senderId) return false;
  const ta = parse(a.createdAt)?.getTime();
  const tb = parse(b.createdAt)?.getTime();
  if (ta === undefined || tb === undefined) return false;
  return Math.abs(tb - ta) <= windowMs;
}

export type LinkPart = { type: "text"; value: string } | { type: "link"; value: string; href: string };

const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;
const TRAILING = /[.,!?;:'"]+$/;

/** Split text into plain and link parts. Only http(s) links are produced. */
export function linkifyParts(text: string): LinkPart[] {
  const parts: LinkPart[] = [];
  let cursor = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const start = match.index ?? 0;
    let raw = match[0];
    // Drop trailing punctuation, and a closing paren that has no opener in the URL.
    raw = raw.replace(TRAILING, "");
    while (raw.endsWith(")") && countChar(raw, "(") < countChar(raw, ")")) {
      raw = raw.slice(0, -1).replace(TRAILING, "");
    }
    if (!raw || raw.toLowerCase() === "www.") continue;
    const href = raw.toLowerCase().startsWith("www.") ? `https://${raw}` : raw;
    if (!isSafeHttpUrl(href)) continue;
    if (start > cursor) parts.push({ type: "text", value: text.slice(cursor, start) });
    parts.push({ type: "link", value: raw, href });
    cursor = start + raw.length;
  }
  if (cursor < text.length) parts.push({ type: "text", value: text.slice(cursor) });
  return parts.length > 0 ? parts : [{ type: "text", value: text }];
}

function countChar(value: string, char: string) {
  let n = 0;
  for (const c of value) if (c === char) n += 1;
  return n;
}

function isSafeHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname);
  } catch {
    return false;
  }
}
