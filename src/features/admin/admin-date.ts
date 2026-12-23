/**
 * Operator console timestamps, always in India time. The zone is pinned so the
 * server (UTC in production) and the operator's browser format the same text:
 * client components render this during hydration, and server-rendered times
 * would otherwise show unlabelled UTC.
 */
export const ADMIN_TIME_ZONE = "Asia/Kolkata";

export function adminDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  // A no-break space ties the time to its am / pm, so a narrow table column breaks after the
  // comma ("23 Dec 2026, / 12:25 am"), never between "12:25" and "am".
  return date
    .toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: ADMIN_TIME_ZONE })
    .replace(/\s(am|pm)$/i, "\u00a0$1");
}
