/**
 * Pure helpers for the operator growth dashboard: week bucketing in
 * Asia/Kolkata and week-over-week change. No I/O here, so it is unit tested.
 */

/** IST is a fixed UTC+05:30 offset with no daylight saving. */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

export const GROWTH_WEEKS = 12;

export type GrowthWeek = {
  /** UTC instant of Monday 00:00 in Asia/Kolkata (inclusive). */
  startIso: string;
  /** UTC instant of the next Monday 00:00 in Asia/Kolkata (exclusive). */
  endIso: string;
  /** Short label for the Monday the week starts on, e.g. "7 Dec". */
  label: string;
  /** True for the week that contains "now", which is still filling up. */
  inProgress: boolean;
};

/** The UTC instant of Monday 00:00 (Asia/Kolkata) for the week that contains `at`. */
export function istWeekStart(at: Date): Date {
  const shifted = at.getTime() + IST_OFFSET_MS;
  const dayStart = Math.floor(shifted / DAY_MS) * DAY_MS;
  // getUTCDay on the shifted clock is the IST weekday: 0 Sunday … 6 Saturday.
  const weekday = new Date(dayStart).getUTCDay();
  const sinceMonday = (weekday + 6) % 7;
  return new Date(dayStart - sinceMonday * DAY_MS - IST_OFFSET_MS);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** "7 Dec" for the IST calendar day of a UTC instant. Locale-independent on purpose. */
export function istDayLabel(at: Date): string {
  const shifted = new Date(at.getTime() + IST_OFFSET_MS);
  return `${shifted.getUTCDate()} ${MONTHS[shifted.getUTCMonth()]}`;
}

/**
 * The last `count` Monday-to-Sunday weeks in Asia/Kolkata, oldest first. The
 * final entry is the week containing `now` and is flagged in progress.
 */
export function lastIstWeeks(now: Date, count = GROWTH_WEEKS): GrowthWeek[] {
  const size = Math.max(1, Math.floor(count));
  const current = istWeekStart(now).getTime();
  return Array.from({ length: size }, (_, index) => {
    const start = current - (size - 1 - index) * WEEK_MS;
    return {
      startIso: new Date(start).toISOString(),
      endIso: new Date(start + WEEK_MS).toISOString(),
      label: istDayLabel(new Date(start)),
      inProgress: index === size - 1,
    };
  });
}

/**
 * Counts timestamps into the given consecutive weeks. Anything outside the
 * window, missing or unparseable is ignored rather than guessed into a bucket.
 */
export function bucketByWeek(timestamps: ReadonlyArray<string | null | undefined>, weeks: readonly GrowthWeek[]): number[] {
  const counts = weeks.map(() => 0);
  if (weeks.length === 0) return counts;
  const first = Date.parse(weeks[0].startIso);
  const last = Date.parse(weeks[weeks.length - 1].endIso);
  for (const value of timestamps) {
    if (!value) continue;
    const at = Date.parse(value);
    if (Number.isNaN(at) || at < first || at >= last) continue;
    const index = Math.floor((at - first) / WEEK_MS);
    if (index >= 0 && index < counts.length) counts[index] += 1;
  }
  return counts;
}

export type WeekChange =
  | { kind: "none" }
  | { kind: "flat"; diff: 0; percent: 0 }
  | { kind: "new"; diff: number; percent: null }
  | { kind: "up" | "down"; diff: number; percent: number };

/**
 * Week-over-week change. A previous week of zero has no percentage: zero to
 * zero is "none", zero to something is "new" (never an infinite or 100% rise).
 */
export function weekOverWeek(current: number, previous: number): WeekChange {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || current < 0 || previous < 0) return { kind: "none" };
  if (previous === 0) {
    return current === 0 ? { kind: "none" } : { kind: "new", diff: current, percent: null };
  }
  const diff = current - previous;
  if (diff === 0) return { kind: "flat", diff: 0, percent: 0 };
  const percent = Math.round((diff / previous) * 1000) / 10;
  return { kind: diff > 0 ? "up" : "down", diff, percent };
}

/** Plain-language change, with the direction in words so it never relies on colour or a sign alone. */
export function describeWeekChange(change: WeekChange): string {
  switch (change.kind) {
    case "none":
      return "No activity in the last two full weeks";
    case "flat":
      return "Same as the week before";
    case "new":
      return `Up from 0 the week before`;
    case "up":
      return `Up ${Math.abs(change.percent)}% on the week before`;
    case "down":
      return `Down ${Math.abs(change.percent)}% on the week before`;
  }
}

/**
 * The two most recent complete weeks of a series whose last entry is the week
 * in progress. Null when the series is too short to compare.
 */
export function lastCompleteWeeks(series: readonly number[]): { latest: number; previous: number } | null {
  if (series.length < 3) return null;
  return { latest: series[series.length - 2], previous: series[series.length - 3] };
}

/** Splits a list into chunks of at most `size`, for bounded `in (...)` filters. */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  const step = Math.max(1, Math.floor(size));
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += step) out.push(items.slice(index, index + step));
  return out;
}

/** Runs a task once a slot is free. */
export type Limiter = <T>(task: () => PromiseLike<T>) => Promise<T>;

/**
 * At most `max` tasks run at once; the rest wait in arrival order. A slot is
 * handed straight to the next waiter, so a late caller cannot jump the queue.
 */
export function createLimiter(max: number): Limiter {
  const size = Math.max(1, Math.floor(max));
  let active = 0;
  const waiting: Array<() => void> = [];
  return async function run<T>(task: () => PromiseLike<T>): Promise<T> {
    if (active >= size) await new Promise<void>((resolve) => waiting.push(resolve));
    else active += 1;
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active -= 1;
    }
  };
}
