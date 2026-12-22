import { DirectorySkeleton, SkeletonPulse } from "@/components/states/skeletons";

/** Matches HireIndexView: masthead, search card, trade tiles, city chips and the action band. */
export function HireIndexSkeleton() {
  return (
    <div className="min-w-0 space-y-9 sm:space-y-11" aria-busy="true" aria-label="Loading hiring pages">
      <div className="min-w-0 space-y-4 sm:space-y-5">
        <div className="min-w-0 space-y-2">
          <SkeletonPulse className="h-3.5 w-12" />
          <SkeletonPulse className="h-8 w-64 max-w-full" />
          <SkeletonPulse className="h-4 w-full max-w-xl" />
        </div>
        <div className="rounded-2xl border border-border bg-white p-4 sm:p-5">
          <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_auto] sm:items-end">
            <SkeletonPulse className="h-11 w-full rounded-lg" />
            <SkeletonPulse className="h-11 w-full rounded-lg" />
            <SkeletonPulse className="h-11 w-full rounded-full sm:w-28" />
          </div>
        </div>
      </div>
      <div className="min-w-0">
        <SkeletonPulse className="h-6 w-56 max-w-full" />
        <SkeletonPulse className="mt-2 h-4 w-full max-w-lg" />
        <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, tile) => (
            <div key={tile} className="rounded-xl border border-border bg-white p-4">
              <div className="flex items-start gap-3">
                <SkeletonPulse className="size-10 rounded-[10px]" />
                <div className="min-w-0 flex-1 space-y-2">
                  <SkeletonPulse className="h-4 w-32" />
                  <SkeletonPulse className="h-3.5 w-40 max-w-full" />
                </div>
              </div>
              <div className="mt-3 flex gap-1.5">
                {Array.from({ length: 3 }).map((__, chip) => (
                  <SkeletonPulse key={chip} className="h-11 w-20 rounded-full sm:h-8" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="min-w-0">
        <SkeletonPulse className="h-6 w-24" />
        <div className="mt-3.5 flex flex-wrap gap-2">
          {Array.from({ length: 6 }).map((_, chip) => (
            <SkeletonPulse key={chip} className="h-11 w-24 rounded-full sm:h-9" />
          ))}
        </div>
      </div>
      <SkeletonPulse className="h-56 w-full rounded-xl md:h-44" />
    </div>
  );
}

/** Matches HireLandingView: breadcrumb, masthead with count chips, the list and the side panel. */
export function HireLandingSkeleton() {
  return (
    <div className="min-w-0" aria-busy="true" aria-label="Loading hiring page">
      <SkeletonPulse className="mb-3 h-4 w-56" />
      <div className="mb-5 space-y-2 border-b border-border pb-5 sm:mb-6 sm:pb-6">
        <SkeletonPulse className="h-3.5 w-24" />
        <SkeletonPulse className="h-8 w-72 max-w-full" />
        <SkeletonPulse className="h-4 w-full max-w-lg" />
        <div className="flex flex-wrap gap-1.5 pt-1.5">
          {Array.from({ length: 3 }).map((_, chip) => (
            <SkeletonPulse key={chip} className="h-7 w-28 rounded-full" />
          ))}
        </div>
      </div>
      <div className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
        <div className="min-w-0 space-y-3">
          <SkeletonPulse className="h-5 w-36" />
          <DirectorySkeleton rows={6} />
        </div>
        <div className="space-y-7">
          <SkeletonPulse className="h-96 w-full rounded-xl" />
          <SkeletonPulse className="h-52 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
