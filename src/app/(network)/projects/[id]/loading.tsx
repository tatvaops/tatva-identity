import { SkeletonPulse } from "@/components/states/skeletons";

/**
 * The project header card as it will land: cover, chips, title, place, summary
 * and the record strip, in the same frame and widths, so nothing jumps when the
 * page arrives. Both project layouts open with this card.
 */
export default function Loading() {
  return (
    <div className="content-wrap pb-10" aria-busy="true" aria-label="Loading project">
      <div className="overflow-hidden rounded-xl border border-border bg-white shadow-[var(--shadow-card)]">
        <SkeletonPulse className="aspect-[16/10] w-full rounded-none sm:aspect-[16/9] lg:aspect-auto lg:h-[26rem]" />
        <div className="space-y-3 px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5">
          <div className="flex gap-1.5">
            <SkeletonPulse className="h-5 w-20 rounded-full" />
            <SkeletonPulse className="h-5 w-14 rounded-full" />
          </div>
          <SkeletonPulse className="h-8 w-3/5 sm:h-10 sm:w-2/5" />
          <SkeletonPulse className="h-4 w-36" />
          <div className="space-y-2 pt-1">
            <SkeletonPulse className="h-4 w-full max-w-[60ch]" />
            <SkeletonPulse className="h-4 w-4/5 max-w-[48ch]" />
          </div>
          <SkeletonPulse className="mt-2 h-16 w-full rounded-xl sm:w-1/2" />
        </div>
        <div className="grid grid-cols-2 gap-4 border-t border-border px-4 py-3.5 sm:flex sm:gap-10 sm:px-6">
          {[0, 1, 2].map((item) => (
            <div key={item} className="space-y-1.5">
              <SkeletonPulse className="h-2.5 w-16" />
              <SkeletonPulse className="h-4 w-20" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
