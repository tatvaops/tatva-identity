/**
 * Times on posts and comments. Pure.
 *
 * These labels depend on the clock and the viewer's time zone, so components render them only
 * after hydration (useHydrated): a label worked out on the server can disagree with the one
 * the phone works out a second later, which breaks hydration.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

function parse(value: string | null | undefined): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

/**
 * How long ago, for a feed: "Just now", "5 min ago", "3 hours ago", "2 days ago", then the date
 * ("14 Dec", or "14 Dec 2025" in another year). Null when the time cannot be read.
 */
export function postAgo(value: string | null | undefined, now: Date = new Date()): string | null {
  const time = parse(value);
  if (time === null) return null;
  const elapsed = now.getTime() - time;
  // A clock a little ahead of the server's reads as "Just now" rather than a time in the future.
  if (elapsed < MINUTE) return "Just now";
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} min ago`;
  if (elapsed < DAY) {
    const hours = Math.floor(elapsed / HOUR);
    return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  }
  if (elapsed < WEEK) {
    const days = Math.floor(elapsed / DAY);
    return days === 1 ? "1 day ago" : `${days} days ago`;
  }
  const date = new Date(time);
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

/** The exact moment, for a tooltip: "14 Dec 2026, 9:41 am". Empty when the time cannot be read. */
export function exactPostTime(value: string | null | undefined): string {
  const time = parse(value);
  if (time === null) return "";
  return new Date(time).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}
