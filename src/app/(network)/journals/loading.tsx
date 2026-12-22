import { SkeletonPulse } from "@/components/states/skeletons";

const CARDS = ["a", "b", "c", "d", "e", "f"];
const WEEKS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];

/** Mirrors the journals directory: masthead, filter toolbar, then timeline cards (health, week strip, latest entry). */
export default function Loading() {
  return (
    <div className="min-w-0" aria-busy="true" aria-label="Loading site journals">
      <div className="mb-5 flex flex-col gap-4 border-b border-border pb-5 sm:mb-6 sm:flex-row sm:items-end sm:justify-between sm:pb-6">
        <div className="min-w-0 flex-1 space-y-2.5">
          <SkeletonPulse className="h-3 w-24" />
          <SkeletonPulse className="h-8 w-64 max-w-full lg:h-10 lg:w-96" />
          <SkeletonPulse className="h-4 w-full max-w-2xl" />
          <SkeletonPulse className="h-4 w-4/5 max-w-xl" />
          <SkeletonPulse className="h-3 w-72 max-w-full" />
        </div>
        <SkeletonPulse className="h-11 w-48 rounded-full sm:h-10" />
      </div>
      <div className="mb-6 flex flex-col gap-2.5 lg:flex-row">
        <SkeletonPulse className="h-11 w-full rounded-lg sm:h-9 lg:w-72" />
        <div className="flex gap-2 overflow-hidden">
          <SkeletonPulse className="h-11 w-28 shrink-0 rounded-lg sm:h-9" />
          <SkeletonPulse className="h-11 w-40 shrink-0 rounded-lg sm:h-9" />
          <SkeletonPulse className="h-11 w-36 shrink-0 rounded-lg sm:h-9" />
        </div>
      </div>
      <SkeletonPulse className="mb-3 h-3.5 w-56" />
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-4" aria-hidden>
        {CARDS.map((key) => (
          <div key={key} className="overflow-hidden rounded-xl border border-border bg-white">
            <div className="p-3.5 sm:p-4">
              <SkeletonPulse className="h-5 w-24 rounded-full" />
              <SkeletonPulse className="mt-3 h-4 w-4/5" />
              <SkeletonPulse className="mt-2 h-3.5 w-3/5" />
              <div className="mt-4 flex items-center justify-between gap-3">
                <SkeletonPulse className="h-3.5 w-14" />
                <SkeletonPulse className="h-3 w-28" />
              </div>
              <div className="mt-2 flex gap-[3px]">
                {WEEKS.map((week) => (
                  <SkeletonPulse key={week} className="h-2 min-w-0 max-w-6 flex-1 rounded-[2px]" />
                ))}
              </div>
              <SkeletonPulse className="mt-4 h-3 w-32" />
              <SkeletonPulse className="mt-2 h-4 w-11/12" />
              <SkeletonPulse className="mt-1.5 h-3.5 w-full" />
              <div className="mt-4 flex items-center gap-2 border-t border-border pt-3">
                <SkeletonPulse className="size-6 shrink-0 rounded-full" />
                <SkeletonPulse className="h-3.5 w-40" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
