import type { Experience } from "@/lib/types/identity";

/**
 * Month-precision date maths for the profile experience timeline.
 * Dates are stored as ISO strings ("2021-03-01", "2021-03" or "2021"). We work in
 * month indexes (year * 12 + month) so time zones can never shift a role by a month.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function monthIndexFromIso(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{4})(?:-(\d{1,2}))?/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = match[2] ? Number(match[2]) : 1;
  if (!Number.isFinite(year) || month < 1 || month > 12) return null;
  return year * 12 + (month - 1);
}

export function monthIndexFromDate(date: Date): number {
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

export function formatMonthIndex(index: number): string {
  const year = Math.floor(index / 12);
  return `${MONTHS[index - year * 12]} ${year}`;
}

/** "1 yr 3 mos", "8 mos", "1 mo", "2 yrs". Null for non-positive spans. */
export function formatMonths(months: number | null): string | null {
  if (months == null || months <= 0) return null;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? "yr" : "yrs"}`);
  if (rest > 0) parts.push(`${rest} ${rest === 1 ? "mo" : "mos"}`);
  return parts.join(" ");
}

/**
 * Whether a credential's expiry date has passed, with a month-precision label
 * ("valid through Apr 2027" / "expired Apr 2023"). Full dates compare by day,
 * month or year only dates by month. Null when the date cannot be read.
 */
export function credentialValidity(
  expiryDate: string | null | undefined,
  now: Date = new Date(),
): { expired: boolean; label: string } | null {
  const index = monthIndexFromIso(expiryDate);
  if (index == null || !expiryDate) return null;
  const day = /^\d{4}-\d{2}-\d{2}/.exec(expiryDate.trim())?.[0] ?? null;
  const expired = day ? day < now.toISOString().slice(0, 10) : index < monthIndexFromDate(now);
  return { expired, label: `${expired ? "expired" : "valid through"} ${formatMonthIndex(index)}` };
}

export type RoleSpan = {
  start: number;
  /** Inclusive end month of the time already worked: never later than the current month. */
  end: number;
  /** Still running: marked current, open-ended, or its declared end month has not come yet. */
  ongoing: boolean;
  /** The end month as entered (it may still be ahead), or null for a current or open-ended role. */
  declaredEnd: number | null;
};

/** Start and declared end of a role, or null without a usable start or with an end before the start. */
function declaredRange(experience: Pick<Experience, "startDate" | "endDate" | "isCurrent">) {
  const start = monthIndexFromIso(experience.startDate);
  if (start == null) return null;
  const declaredEnd = experience.isCurrent ? null : monthIndexFromIso(experience.endDate);
  if (declaredEnd != null && declaredEnd < start) return null;
  return { start, declaredEnd };
}

/**
 * Inclusive span of the time worked in one role. Open-ended and current roles run to `now`, and a
 * contract end date that is still ahead counts only up to `now`: months that have not happened are
 * never counted. Null without a usable start, for a reversed range, or before the role has started.
 */
export function roleSpan(
  experience: Pick<Experience, "startDate" | "endDate" | "isCurrent">,
  now: Date = new Date(),
): RoleSpan | null {
  const range = declaredRange(experience);
  if (!range) return null;
  const current = monthIndexFromDate(now);
  const ongoing = range.declaredEnd == null || range.declaredEnd > current;
  const end = ongoing ? current : (range.declaredEnd as number);
  if (end < range.start) return null;
  return { start: range.start, end, ongoing, declaredEnd: range.declaredEnd };
}

/** Months in a span, counting both the first and last month (Jan–Mar = 3). */
export function spanMonths(span: RoleSpan | null): number | null {
  if (!span) return null;
  return span.end - span.start + 1;
}

/** Total months of declared experience with overlapping roles merged, so concurrent roles never double count. */
export function totalExperienceMonths(
  experiences: Pick<Experience, "startDate" | "endDate" | "isCurrent">[],
  now: Date = new Date(),
): number {
  const spans = experiences
    .map((experience) => roleSpan(experience, now))
    .filter((span): span is RoleSpan => span !== null)
    .sort((a, b) => a.start - b.start);
  let total = 0;
  let current: { start: number; end: number } | null = null;
  for (const span of spans) {
    if (!current || span.start > current.end + 1) {
      if (current) total += current.end - current.start + 1;
      current = { start: span.start, end: span.end };
    } else {
      current.end = Math.max(current.end, span.end);
    }
  }
  if (current) total += current.end - current.start + 1;
  return total;
}

/** Current roles first, then most recent end, then most recent start; undated roles last. */
export function sortExperiencesForTimeline<T extends Pick<Experience, "startDate" | "endDate" | "isCurrent">>(
  experiences: T[],
  now: Date = new Date(),
): T[] {
  return [...experiences].sort((a, b) => {
    const spanA = roleSpan(a, now);
    const spanB = roleSpan(b, now);
    if (!spanA && !spanB) return 0;
    if (!spanA) return 1;
    if (!spanB) return -1;
    if (spanA.ongoing !== spanB.ongoing) return spanA.ongoing ? -1 : 1;
    if (spanB.end !== spanA.end) return spanB.end - spanA.end;
    return spanB.start - spanA.start;
  });
}

/**
 * "Mar 2021 – Present" / "Mar 2021 – Jun 2023" / null when the start is unknown or the range is
 * reversed. The dates are printed as declared, so a contract that ends next year still shows its
 * end month; only the counted duration (roleSpan) stops at today.
 */
export function formatRoleRange(
  experience: Pick<Experience, "startDate" | "endDate" | "isCurrent">,
  now: Date = new Date(),
): string | null {
  void now;
  const range = declaredRange(experience);
  if (!range) return null;
  return `${formatMonthIndex(range.start)} – ${range.declaredEnd == null ? "Present" : formatMonthIndex(range.declaredEnd)}`;
}
