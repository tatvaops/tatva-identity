import { SkeletonPulse } from "@/components/states/skeletons";

/** Name widths for the placeholder rows, so the list does not read as one repeated block. */
const ROWS = ["w-32", "w-40", "w-28", "w-36", "w-24"];

/** The inbox's own shape while it loads: the page head, the list and, on wide screens, the thread. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading messages">
      <div className="mb-3 sm:mb-4">
        <h1 className="type-display text-[1.625rem] text-foreground sm:text-[2rem]">Messages</h1>
      </div>
      <div className="-mx-4 grid grid-cols-[minmax(0,1fr)] overflow-hidden border-y border-border bg-white md:mx-0 md:rounded-xl md:border-x md:shadow-[var(--shadow-card)] lg:h-[calc(100dvh-11rem)] lg:min-h-[32rem] lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)]">
        <div className="min-w-0 border-border lg:border-r" aria-hidden>
          <div className="border-b border-border p-3">
            <SkeletonPulse className="h-11 w-full rounded-xl sm:h-10" />
          </div>
          <ul className="divide-y divide-border/70">
            {ROWS.map((width) => (
              <li key={width} className="flex items-center gap-3 px-4 py-3">
                <SkeletonPulse className="size-11 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <SkeletonPulse className={`h-3.5 ${width}`} />
                    <SkeletonPulse className="h-3 w-10" />
                  </div>
                  <SkeletonPulse className="h-3 w-4/5" />
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="hidden min-w-0 flex-col lg:flex" aria-hidden>
          <div className="flex min-h-14 items-center gap-3 border-b border-border px-3 py-2">
            <SkeletonPulse className="size-10 shrink-0 rounded-full" />
            <div className="space-y-1.5">
              <SkeletonPulse className="h-3.5 w-36" />
              <SkeletonPulse className="h-3 w-24" />
            </div>
          </div>
          <div className="flex-1 space-y-2.5 bg-background px-5 pt-4">
            <SkeletonPulse className="h-10 w-2/5 rounded-2xl" />
            <SkeletonPulse className="ml-auto h-10 w-1/3 rounded-2xl" />
            <SkeletonPulse className="h-16 w-1/2 rounded-2xl" />
          </div>
          <div className="border-t border-border p-3">
            <SkeletonPulse className="h-11 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
