import { Badge } from "@/components/ui/badge";
import { DEMO_DESCRIPTION, DEMO_LABEL, isDemoRecordId } from "@/lib/domain/demo";
import { cn } from "@/lib/utils";

/**
 * Visible "Demo" label for demonstration records. Renders nothing for live
 * records, so it can be placed on every card and detail header. Works in
 * server and client components (no data fetching).
 *
 * Deliberately quiet: a list page can carry two dozen of these, so it is the
 * neutral Badge "demo" chip (white with a dashed edge, the same size as the
 * chips beside it). Amber stays reserved for things that need attention.
 */
export function DemoBadge({ id, className }: Readonly<{ id: string | null | undefined; className?: string }>) {
  if (!isDemoRecordId(id)) return null;
  return (
    // `relative` keeps the screen-reader note positioned inside the chip. Without it the note (absolute, from
    // sr-only) is placed against the page body, escapes the clip of a sideways-scrolling card strip, and makes
    // the whole page scroll sideways on phones.
    <Badge variant="demo" title={DEMO_DESCRIPTION} className={cn("relative w-fit shrink-0", className)}>
      {DEMO_LABEL}
      <span className="sr-only">: {DEMO_DESCRIPTION}</span>
    </Badge>
  );
}
