import { SkeletonPulse } from "@/components/states/skeletons";

/** Loading shape for /jobs/alerts: heading, alert cards, recent matches, and the new-alert form. */
export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-6xl" aria-busy="true" aria-label="Loading job alerts">
      <div className="mb-4 space-y-2.5 sm:mb-5">
        <SkeletonPulse className="h-3 w-24" />
        <SkeletonPulse className="h-8 w-48 max-w-full md:h-10" />
        <SkeletonPulse className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-8">
        <div className="min-w-0 space-y-8">
          <div className="space-y-3">
            <SkeletonPulse className="h-5 w-32" />
            {Array.from({ length: 2 }, (_, index) => (
              <div key={index} className="flex items-start gap-3 rounded-xl border border-border bg-white px-4 py-4">
                <div className="min-w-0 flex-1 space-y-2">
                  <SkeletonPulse className="h-4 w-1/2" />
                  <SkeletonPulse className="h-3 w-3/4" />
                </div>
                <SkeletonPulse className="h-7 w-12 shrink-0 rounded-full" />
              </div>
            ))}
          </div>
          <div className="space-y-3">
            <SkeletonPulse className="h-5 w-40" />
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-white">
              {Array.from({ length: 3 }, (_, index) => (
                <li key={index} className="flex items-start gap-3 px-3.5 py-3.5 sm:px-4">
                  <SkeletonPulse className="size-11 shrink-0 rounded-[10px]" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <SkeletonPulse className="h-4 w-3/5" />
                    <SkeletonPulse className="h-3 w-2/5" />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <SkeletonPulse className="hidden h-72 w-full rounded-xl lg:block" />
      </div>
    </div>
  );
}
