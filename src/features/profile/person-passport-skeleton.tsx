import { SkeletonPulse } from "@/components/states/skeletons";

/**
 * The header card of the summary layout: slim band, photo, name, facts and the action row.
 * On person pages the three summary rows sit inside it below lg.
 */
function HeaderCardSkeleton({ summaryRows = false }: Readonly<{ summaryRows?: boolean }>) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-white shadow-[var(--shadow-card)]">
      <SkeletonPulse className="h-14 w-full rounded-none" />
      <div className="px-3.5 pb-4 sm:px-5 sm:pb-5 lg:px-6">
        <SkeletonPulse className="-mt-10 size-[88px] rounded-full ring-4 ring-white" />
        <SkeletonPulse className="mt-3 h-3 w-28" />
        <SkeletonPulse className="mt-2 h-8 w-2/3 sm:w-1/2" />
        <SkeletonPulse className="mt-2.5 h-4 w-5/6" />
        <SkeletonPulse className="mt-2.5 h-4 w-3/5" />
        <div className="mt-4 grid grid-cols-2 gap-2 sm:flex">
          <SkeletonPulse className="col-span-2 h-11 rounded-full sm:h-9 sm:w-40" />
          <SkeletonPulse className="h-11 rounded-full sm:h-9 sm:w-28" />
          <SkeletonPulse className="h-11 rounded-full sm:h-9 sm:w-32" />
        </div>
        {summaryRows ? (
          <div className="mt-4 space-y-3 rounded-lg border border-border p-3 lg:hidden">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="flex gap-3">
                <SkeletonPulse className="size-7 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <SkeletonPulse className="h-3.5 w-24" />
                  <SkeletonPulse className="h-3 w-3/4" />
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Loading state for person passports, shaped like the summary layout (slim band, photo,
 * name, the action row and the three summary rows; the desktop rail beside it), so the
 * page does not jump when it arrives.
 */
export function PersonPassportSkeleton() {
  return (
    <div className="content-wrap pb-8 sm:pb-10" aria-busy="true" aria-label="Loading passport">
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          <HeaderCardSkeleton summaryRows />
          <SkeletonPulse className="h-44 w-full rounded-xl" />
        </div>
        <div className="hidden space-y-5 lg:block">
          <SkeletonPulse className="h-60 w-full rounded-xl" />
          <SkeletonPulse className="h-48 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

/**
 * Loading state for /passport/[handle] in the summary layout: one centred column with the
 * header card, the passport summary beside the QR card, the section links and a section.
 */
export function PublicPassportSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-8 sm:space-y-5 sm:pb-10" aria-busy="true" aria-label="Loading passport">
      <HeaderCardSkeleton />
      <div className="grid gap-4 sm:gap-5 md:grid-cols-[minmax(0,1fr)_220px] md:items-start">
        <SkeletonPulse className="h-48 w-full rounded-xl" />
        <SkeletonPulse className="h-56 w-full rounded-xl" />
      </div>
      <SkeletonPulse className="h-11 w-full rounded-xl" />
      <SkeletonPulse className="h-44 w-full rounded-xl" />
    </div>
  );
}
