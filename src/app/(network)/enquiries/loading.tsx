import { MastheadSkeleton, SkeletonPulse } from "@/components/states/skeletons";

/** The enquiries page loading: head and tabs, the four figures, filters, then request rows. */
export default function Loading() {
  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl space-y-4" aria-busy="true" aria-label="Loading your enquiries">
      <MastheadSkeleton />
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-4" aria-hidden>
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="space-y-2 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
            <SkeletonPulse className="h-3 w-16" />
            <SkeletonPulse className="h-6 w-10" />
          </div>
        ))}
      </div>
      <div className="flex gap-1.5" aria-hidden>
        {Array.from({ length: 4 }, (_, index) => (
          <SkeletonPulse key={index} className="h-11 w-20 rounded-full sm:h-9" />
        ))}
      </div>
      <ul className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border bg-white" aria-hidden>
        {Array.from({ length: 3 }, (_, index) => (
          <li key={index} className="flex items-start gap-3 px-3.5 py-3.5 sm:px-5 sm:py-4">
            <SkeletonPulse className="size-10 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <SkeletonPulse className="h-4 w-2/5" />
              <SkeletonPulse className="h-3 w-3/5" />
              <SkeletonPulse className="h-4 w-4/5" />
              <div className="flex gap-2 pt-1">
                <SkeletonPulse className="h-11 w-28 rounded-full sm:h-9" />
                <SkeletonPulse className="h-11 w-32 rounded-full sm:h-9" />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
