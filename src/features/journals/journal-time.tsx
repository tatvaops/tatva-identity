"use client";

import { useHydrated } from "@/features/messaging/use-hydrated";
import { journalAgo, journalDateLabel } from "@/lib/domain/site-journal";

/**
 * A moment in a journal as relative words ("3 days ago").
 *
 * The server renders before the browser does, so relative words worked out
 * during the server render can differ from the browser's first render ("less
 * than a minute ago" against "1 minute ago") and break hydration. Until the page
 * has hydrated this shows the date in India time ("9 Dec 2026"), which is the
 * same everywhere; then it switches to relative words. The date stays as the
 * tooltip, and `dateTime` carries the exact moment.
 *
 * Renders nothing when the value cannot be read.
 */
export function JournalTime({
  value,
  prefix,
  className,
}: Readonly<{
  value: string | null | undefined;
  /** Words before the time, for example "Updated". */
  prefix?: string;
  className?: string;
}>) {
  const hydrated = useHydrated();
  const absolute = journalDateLabel(value);
  if (!value || !absolute) return null;
  const relative = hydrated ? journalAgo(value) : null;
  return (
    <time dateTime={new Date(value).toISOString()} title={absolute} className={className}>
      {prefix ? `${prefix} ` : null}
      {relative ?? absolute}
    </time>
  );
}
