/**
 * Today / Earlier grouping for the notification list. Pure: the clock is passed in.
 *
 * "Today" is the viewer's local calendar day, which the server does not know
 * (it runs in UTC, the viewer is usually in IST). So `now` is null during
 * server rendering and hydration, and the list then comes back as one group
 * with no day label; the caller splits it once the browser's clock is known.
 */
export type NotificationGroup<T> = {
  key: "latest" | "today" | "yesterday" | "week" | "earlier";
  title: string;
  rows: T[];
};

function sameLocalDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function groupNotificationsByDay<T extends { createdAt: string }>(
  items: readonly T[],
  now: Date | null,
): NotificationGroup<T>[] {
  if (items.length === 0) return [];
  if (!now) return [{ key: "latest", title: "Latest", rows: [...items] }];
  const today: T[] = [];
  const earlier: T[] = [];
  for (const item of items) {
    const created = new Date(item.createdAt);
    // An unreadable date is never claimed to be from today.
    if (!Number.isNaN(created.getTime()) && sameLocalDay(created, now)) today.push(item);
    else earlier.push(item);
  }
  const groups: NotificationGroup<T>[] = [];
  if (today.length > 0) groups.push({ key: "today", title: "Today", rows: today });
  if (earlier.length > 0) groups.push({ key: "earlier", title: "Earlier", rows: earlier });
  return groups;
}

/* ------------------------------------------------------------------------------------------ */
/* Day groups and times in India time (feature messaging-actionable-notifications)           */
/*                                                                                            */
/* The server passes the clock it rendered with, and days are counted in India time (the      */
/* product serves India, as member-today's dates do). Server and browser therefore draw the   */
/* same groups and the same times: nothing jumps after hydration and nothing mismatches.      */
/* Formatting is done by hand, not with Intl, so two ICU versions cannot disagree either.     */
/* ------------------------------------------------------------------------------------------ */

const INDIA_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** The India calendar day of an instant, counted from 1 Jan 1970. */
function indiaDay(ms: number) {
  return Math.floor((ms + INDIA_OFFSET_MS) / DAY_MS);
}

/** The instant shifted so its UTC fields read as India wall time. */
function indiaWall(ms: number) {
  return new Date(ms + INDIA_OFFSET_MS);
}

function readTime(iso: string): number | null {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

/** "6:05 pm", India time. */
function indiaClock(ms: number) {
  const wall = indiaWall(ms);
  const hours = wall.getUTCHours();
  const minutes = String(wall.getUTCMinutes()).padStart(2, "0");
  return `${((hours + 11) % 12) + 1}:${minutes} ${hours < 12 ? "am" : "pm"}`;
}

/** "12 Dec", with the year when it is not the current one. India time. */
function indiaDate(ms: number, now: number) {
  const wall = indiaWall(ms);
  const label = `${wall.getUTCDate()} ${MONTHS[wall.getUTCMonth()]}`;
  return wall.getUTCFullYear() === indiaWall(now).getUTCFullYear() ? label : `${label} ${wall.getUTCFullYear()}`;
}

export type NotificationDayKey = "today" | "yesterday" | "week" | "earlier";

/** Which day group an instant falls in, seen from `now`. A future time (clock drift) is today. */
export function notificationDayKey(iso: string, now: number): NotificationDayKey {
  const ms = readTime(iso);
  // An unreadable date is never claimed to be recent.
  if (ms === null) return "earlier";
  const gap = indiaDay(now) - indiaDay(ms);
  if (gap <= 0) return "today";
  if (gap === 1) return "yesterday";
  if (gap < 7) return "week";
  return "earlier";
}

const DAY_TITLES: Readonly<Record<NotificationDayKey, string>> = {
  today: "Today",
  yesterday: "Yesterday",
  week: "Last 7 days",
  earlier: "Earlier",
};

const DAY_ORDER: readonly NotificationDayKey[] = ["today", "yesterday", "week", "earlier"];

/** Today, Yesterday, Last 7 days, Earlier (India days). Empty groups are left out; order inside is kept. */
export function groupNotificationsByIndiaDay<T extends { createdAt: string }>(items: readonly T[], now: number): NotificationGroup<T>[] {
  const buckets: Record<NotificationDayKey, T[]> = { today: [], yesterday: [], week: [], earlier: [] };
  for (const item of items) buckets[notificationDayKey(item.createdAt, now)].push(item);
  return DAY_ORDER.filter((key) => buckets[key].length > 0).map((key) => ({ key, title: DAY_TITLES[key], rows: buckets[key] }));
}

/**
 * The time on a row, worded for the group it sits in: "Just now" and "3 hours ago" today,
 * "6:05 pm" under Yesterday, "Mon, 6:05 pm" in the last week, "12 Dec" before that.
 * Null when the date cannot be read.
 */
export function notificationTimeLabel(iso: string, now: number): string | null {
  const ms = readTime(iso);
  if (ms === null) return null;
  const elapsed = now - ms;
  switch (notificationDayKey(iso, now)) {
    case "today": {
      if (elapsed < 60_000) return "Just now";
      const minutes = Math.floor(elapsed / 60_000);
      if (minutes < 60) return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;
      const hours = Math.floor(minutes / 60);
      return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
    }
    case "yesterday":
      return indiaClock(ms);
    case "week":
      return `${WEEKDAYS[((indiaDay(ms) % 7) + 11) % 7]}, ${indiaClock(ms)}`;
    default:
      return indiaDate(ms, now);
  }
}

/** "22 Dec 2026, 6:05 pm IST": the exact time, for a hover title. Null when unreadable. */
export function notificationExactTime(iso: string): string | null {
  const ms = readTime(iso);
  if (ms === null) return null;
  const wall = indiaWall(ms);
  return `${wall.getUTCDate()} ${MONTHS[wall.getUTCMonth()]} ${wall.getUTCFullYear()}, ${indiaClock(ms)} IST`;
}
