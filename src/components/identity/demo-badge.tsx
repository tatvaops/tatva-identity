import { DEMO_DESCRIPTION, DEMO_LABEL, isDemoRecordId } from "@/lib/domain/demo";
import { cn } from "@/lib/utils";

/**
 * Visible "Demo" label for demonstration records. Renders nothing for live
 * records, so it can be placed on every card and detail header. Works in
 * server and client components (no data fetching).
 */
export function DemoBadge({ id, className }: Readonly<{ id: string | null | undefined; className?: string }>) {
  if (!isDemoRecordId(id)) return null;
  return (
    <span
      title={DEMO_DESCRIPTION}
      className={cn(
        "inline-flex w-fit shrink-0 items-center rounded-sm border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-amber-900",
        className,
      )}
    >
      {DEMO_LABEL}
      <span className="sr-only">: {DEMO_DESCRIPTION}</span>
    </span>
  );
}
