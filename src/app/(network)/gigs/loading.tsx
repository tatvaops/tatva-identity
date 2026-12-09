import { DirectorySkeleton, SkeletonPulse } from "@/components/states/skeletons";

export default function Loading() {
  return (
    <div className="space-y-4 sm:space-y-5" aria-busy="true" aria-label="Loading gigs">
      <div className="space-y-2">
        <SkeletonPulse className="h-3 w-24" />
        <SkeletonPulse className="h-8 w-32 sm:h-9" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-5">
        <div className="hidden space-y-3.5 rounded-lg border border-border bg-white p-3.5 sm:p-4 lg:block">
          <SkeletonPulse className="h-3 w-20" />
          <SkeletonPulse className="h-11 w-full sm:h-10" />
          <SkeletonPulse className="h-11 w-full sm:h-10" />
        </div>
        <DirectorySkeleton rows={8} />
      </div>
    </div>
  );
}
