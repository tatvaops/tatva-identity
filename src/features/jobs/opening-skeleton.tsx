import { SkeletonPulse } from "@/components/states/skeletons";

/** Loading shape for the jobs and gigs boards: masthead, toolbar, dense rows, rail. */
export function OpeningBoardSkeleton({ label }: Readonly<{ label: string }>) {
  return (
    <div aria-busy="true" aria-label={label}>
      <div className="mb-4 space-y-2.5 border-b border-border pb-4 sm:mb-5 sm:pb-5">
        <SkeletonPulse className="h-3 w-16" />
        <SkeletonPulse className="h-8 w-64 max-w-full lg:h-10" />
        <SkeletonPulse className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-6">
        <div className="min-w-0 space-y-3">
          <SkeletonPulse className="h-11 w-full rounded-lg lg:h-10" />
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-white">
            {Array.from({ length: 8 }, (_, index) => (
              <li key={index} className="flex items-start gap-3 px-3.5 py-3.5 sm:px-4">
                <SkeletonPulse className="size-11 shrink-0 rounded-[10px]" />
                <div className="min-w-0 flex-1 space-y-2">
                  <SkeletonPulse className="h-4 w-3/5" />
                  <SkeletonPulse className="h-3 w-2/5" />
                  <SkeletonPulse className="h-5 w-48 max-w-full" />
                </div>
                <SkeletonPulse className="hidden h-4 w-24 sm:block" />
              </li>
            ))}
          </ul>
        </div>
        <div className="hidden lg:block">
          <SkeletonPulse className="h-40 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
