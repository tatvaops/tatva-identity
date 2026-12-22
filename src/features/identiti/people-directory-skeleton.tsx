import { SkeletonPulse } from "@/components/states/skeletons";

/** Loading shape for /professionals and /gig-workers: masthead, toolbar and a card grid. */
export function PeopleDirectorySkeleton({ tall = false }: Readonly<{ tall?: boolean }>) {
  return (
    <div className="min-w-0 space-y-4 sm:space-y-5" aria-busy="true" aria-label="Loading directory">
      <div>
        <SkeletonPulse className="h-3 w-28" />
        <SkeletonPulse className="mt-2.5 h-8 w-52 md:h-11 md:w-72" />
        <SkeletonPulse className="mt-3 h-4 w-full max-w-xl" />
        <div className="mt-5 flex gap-5 border-b border-border pb-3">
          <SkeletonPulse className="h-4 w-24" />
          <SkeletonPulse className="h-4 w-20" />
        </div>
      </div>
      <div className="flex gap-2">
        <SkeletonPulse className="h-11 flex-1 rounded-lg" />
        <SkeletonPulse className="hidden h-11 flex-1 rounded-lg md:block" />
        <SkeletonPulse className="hidden h-11 flex-1 rounded-lg md:block" />
        <SkeletonPulse className="h-11 w-24 rounded-lg md:w-20" />
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 12 }).map((_, index) => (
          <div key={index} className="overflow-hidden rounded-xl border border-border bg-white">
            <div className="flex gap-3 p-4">
              <SkeletonPulse className="size-14 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1">
                <SkeletonPulse className="h-5 w-2/5" />
                <SkeletonPulse className="mt-2 h-4 w-4/5" />
                <SkeletonPulse className="mt-2 h-3.5 w-1/2" />
              </div>
            </div>
            {tall ? (
              <div className="grid grid-cols-3 gap-1.5 px-4">
                <SkeletonPulse className="aspect-[4/3] rounded-lg" />
                <SkeletonPulse className="aspect-[4/3] rounded-lg" />
                <SkeletonPulse className="aspect-[4/3] rounded-lg" />
              </div>
            ) : null}
            <div className="flex gap-1.5 px-4 pb-4 pt-3">
              <SkeletonPulse className="h-6 w-20 rounded-full" />
              <SkeletonPulse className="h-6 w-16 rounded-full" />
            </div>
            <div className="border-t border-border/70 px-4 py-2.5">
              <SkeletonPulse className="h-6 w-28 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
