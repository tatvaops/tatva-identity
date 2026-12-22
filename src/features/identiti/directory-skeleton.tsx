import { SkeletonPulse } from "@/components/states/skeletons";

/** Loading state that matches the directory layout: masthead, toolbar, then cards. */
export function DirectoryGridSkeleton({
  label,
  variant = "rows",
  tabs = false,
}: Readonly<{ label: string; variant?: "rows" | "photos"; tabs?: boolean }>) {
  return (
    <div className="min-w-0" aria-busy="true" aria-label={label}>
      <div className="mb-4 sm:mb-5">
        <SkeletonPulse className="h-3 w-24" />
        <SkeletonPulse className="mt-2.5 h-8 w-56 md:h-10 md:w-72" />
        <SkeletonPulse className="mt-3 h-4 w-full max-w-xl" />
        {tabs ? <SkeletonPulse className="mt-5 h-9 w-full max-w-sm" /> : null}
      </div>
      <div className="mb-4 flex gap-2">
        <SkeletonPulse className="h-11 flex-1 rounded-lg" />
        <SkeletonPulse className="h-11 w-24 rounded-lg" />
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3.5 lg:grid-cols-3">
        {Array.from({ length: variant === "photos" ? 6 : 9 }).map((_, index) =>
          variant === "photos" ? (
            <div key={index} className="overflow-hidden rounded-xl border border-border bg-white">
              <SkeletonPulse className="aspect-[4/3] w-full rounded-none" />
              <div className="space-y-2 p-4">
                <SkeletonPulse className="h-3 w-24" />
                <SkeletonPulse className="h-4 w-3/4" />
                <SkeletonPulse className="h-3 w-1/2" />
              </div>
            </div>
          ) : (
            <div key={index} className="flex gap-3 rounded-xl border border-border bg-white p-4">
              <SkeletonPulse className="size-12 shrink-0 rounded-[10px]" />
              <div className="min-w-0 flex-1 space-y-2">
                <SkeletonPulse className="h-3 w-20" />
                <SkeletonPulse className="h-4 w-3/4" />
                <SkeletonPulse className="h-3 w-2/3" />
              </div>
            </div>
          ),
        )}
      </div>
    </div>
  );
}
