import { SkeletonPulse } from "@/components/states/skeletons";

/*
 * Loading shapes for one job or gig and for its applicant list. The gig routes
 * import this module too, so both kinds load the same way.
 */

/** A job or gig page: breadcrumb, header card with facts, the body and the side panel. */
export function OpeningDetailSkeleton({ label }: Readonly<{ label: string }>) {
  return (
    <div className="content-wrap" aria-busy="true" aria-label={label}>
      <div className="mb-3 flex min-h-11 items-center sm:min-h-5">
        <SkeletonPulse className="h-3.5 w-20" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6">
        <div className="min-w-0 space-y-4">
          <div className="surface-card overflow-hidden">
            <SkeletonPulse className="h-14 w-full rounded-none sm:h-16" />
            <div className="px-4 pb-4 sm:px-6 sm:pb-5">
              <SkeletonPulse className="-mt-7 size-14 rounded-xl ring-4 ring-white" />
              <SkeletonPulse className="mt-3 h-3.5 w-32" />
              <SkeletonPulse className="mt-2 h-7 w-4/5 sm:h-9" />
              <SkeletonPulse className="mt-2.5 h-3.5 w-3/5" />
            </div>
            <div className="grid grid-cols-2 border-t border-border md:grid-cols-4">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="space-y-2 px-4 py-3 sm:px-5">
                  <SkeletonPulse className="h-3 w-14" />
                  <SkeletonPulse className="h-4 w-24 max-w-full" />
                </div>
              ))}
            </div>
          </div>
          <div className="surface-card space-y-2.5 p-4 lg:hidden">
            <SkeletonPulse className="h-11 w-full rounded-lg" />
            <SkeletonPulse className="h-11 w-full rounded-lg" />
          </div>
          <div className="surface-card space-y-3 px-4 py-5 sm:px-6 sm:py-6">
            <SkeletonPulse className="h-5 w-28" />
            <SkeletonPulse className="h-4 w-full" />
            <SkeletonPulse className="h-4 w-11/12" />
            <SkeletonPulse className="h-4 w-4/5" />
            <SkeletonPulse className="h-4 w-2/3" />
          </div>
        </div>
        <div className="hidden lg:block">
          <div className="surface-card space-y-3 p-4">
            <SkeletonPulse className="h-5 w-32" />
            <SkeletonPulse className="h-4 w-3/4" />
            <SkeletonPulse className="h-9 w-full rounded-lg" />
            <SkeletonPulse className="h-9 w-full rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  );
}

/** The applicant list: head with title and count, stage tabs, then applicant rows. */
export function ApplicantListSkeleton({ label }: Readonly<{ label: string }>) {
  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl" aria-busy="true" aria-label={label}>
      <div className="mb-3 flex flex-col gap-3 border-b border-border pb-4 sm:mb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6 sm:pb-5">
        <div className="min-w-0 flex-1 space-y-2">
          <SkeletonPulse className="h-7 w-3/4 sm:h-9 sm:w-2/3" />
          <SkeletonPulse className="h-4 w-40" />
        </div>
        <div className="flex gap-2">
          <SkeletonPulse className="h-11 flex-1 rounded-lg sm:h-9 sm:w-28 sm:flex-none" />
          <SkeletonPulse className="h-11 flex-1 rounded-lg sm:h-9 sm:w-24 sm:flex-none" />
        </div>
      </div>
      <div className="mb-3 flex gap-1.5 overflow-hidden py-2">
        {["w-16", "w-24", "w-28", "w-24"].map((width, index) => (
          <SkeletonPulse key={index} className={`h-11 shrink-0 rounded-full sm:h-9 ${width}`} />
        ))}
      </div>
      <ul className="surface-card divide-y divide-border overflow-hidden">
        {Array.from({ length: 3 }, (_, index) => (
          <li key={index} className="space-y-3 px-3.5 py-3.5 sm:px-4">
            <div className="flex items-center gap-3">
              <SkeletonPulse className="size-11 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <SkeletonPulse className="h-4 w-2/5" />
                <SkeletonPulse className="h-3 w-3/5" />
              </div>
              <SkeletonPulse className="h-6 w-20 shrink-0 rounded-full" />
            </div>
            <div className="flex gap-2 sm:pl-14">
              <SkeletonPulse className="h-11 flex-1 rounded-lg sm:h-9 sm:w-28 sm:flex-none" />
              <SkeletonPulse className="h-11 w-24 shrink-0 rounded-lg sm:h-9" />
              <SkeletonPulse className="h-11 w-11 shrink-0 rounded-lg sm:h-9 sm:w-24" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
