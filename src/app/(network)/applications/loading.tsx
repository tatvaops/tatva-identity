import { SkeletonPulse } from "@/components/states/skeletons";

/** The applications page loading: head, then application cards with their stage bars. */
export default function Loading() {
  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl" aria-busy="true" aria-label="Loading your applications">
      <div className="mb-4 flex flex-col gap-3 sm:mb-5 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1 space-y-2">
          <SkeletonPulse className="h-7 w-56 max-w-full sm:h-9 sm:w-72" />
          <SkeletonPulse className="h-4 w-64 max-w-full" />
        </div>
        <SkeletonPulse className="h-11 w-32 rounded-lg sm:h-9" />
      </div>
      <SkeletonPulse className="mb-2.5 h-4 w-28" />
      <ul className="space-y-2.5">
        {Array.from({ length: 3 }, (_, index) => (
          <li key={index} className="surface-card p-3.5 sm:p-4">
            <div className="flex items-start gap-3">
              <SkeletonPulse className="size-11 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1 space-y-2">
                <SkeletonPulse className="h-3 w-28" />
                <SkeletonPulse className="h-4 w-3/5" />
                <SkeletonPulse className="h-3 w-2/5" />
              </div>
            </div>
            <div className="mt-4 grid grid-cols-5 gap-0.5 sm:gap-1">
              {Array.from({ length: 5 }, (_, step) => (
                <div key={step} className="space-y-1.5">
                  <SkeletonPulse className="h-1.5 w-full rounded-full" />
                  <SkeletonPulse className="h-2.5 w-3/4" />
                </div>
              ))}
            </div>
            <div className="mt-3 flex gap-2 border-t border-border pt-3">
              <SkeletonPulse className="h-11 flex-1 rounded-lg sm:h-9 sm:w-28 sm:flex-none" />
              <SkeletonPulse className="h-11 flex-1 rounded-lg sm:h-9 sm:w-40 sm:flex-none" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
