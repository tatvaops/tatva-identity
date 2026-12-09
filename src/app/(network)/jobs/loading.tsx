import { DirectorySkeleton, SkeletonPulse } from "@/components/states/skeletons";

export default function Loading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading jobs">
      <div className="space-y-2">
        <SkeletonPulse className="h-3 w-24" />
        <SkeletonPulse className="h-9 w-40" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-8">
        <div className="hidden space-y-4 rounded-lg border border-border bg-white p-4 lg:block">
          <SkeletonPulse className="h-3 w-20" />
          <SkeletonPulse className="h-11 w-full" />
          <SkeletonPulse className="h-11 w-full" />
        </div>
        <DirectorySkeleton rows={8} />
      </div>
    </div>
  );
}
