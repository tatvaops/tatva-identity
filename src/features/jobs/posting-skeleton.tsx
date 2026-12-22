import { SkeletonPulse } from "@/components/states/skeletons";

/** Loading state for the job and gig create / edit pages: header, form and side panel. */
export function PostingFormSkeleton({ label }: Readonly<{ label: string }>) {
  return (
    <div className="mx-auto max-w-6xl space-y-4 sm:space-y-5" aria-busy="true" aria-label={label}>
      <div className="space-y-2">
        <SkeletonPulse className="h-3 w-20" />
        <SkeletonPulse className="h-8 w-48 sm:h-9" />
        <SkeletonPulse className="h-4 w-full max-w-md" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-5">
        <div className="space-y-5 rounded-lg border border-border bg-white p-3.5 sm:p-5">
          {[0, 1, 2].map((section) => (
            <div key={section} className="space-y-3">
              <SkeletonPulse className="h-5 w-32" />
              <SkeletonPulse className="h-11 w-full sm:h-10" />
              <div className="grid gap-3 sm:grid-cols-2">
                <SkeletonPulse className="h-11 w-full sm:h-10" />
                <SkeletonPulse className="h-11 w-full sm:h-10" />
              </div>
            </div>
          ))}
        </div>
        <div className="hidden space-y-3 lg:block">
          <SkeletonPulse className="h-40 w-full rounded-lg" />
          <SkeletonPulse className="h-72 w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}
