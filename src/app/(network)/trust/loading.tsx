import { SkeletonPulse } from "@/components/states/skeletons";

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-[1080px] pb-12" role="status" aria-busy="true">
      <span className="sr-only">Loading how verification works</span>
      <div className="pt-2 pb-8 sm:pt-6 sm:pb-12">
        <SkeletonPulse className="h-3 w-32" />
        <SkeletonPulse className="mt-4 h-10 w-full max-w-xl sm:h-14" />
        <SkeletonPulse className="mt-5 h-4 w-full max-w-2xl" />
        <SkeletonPulse className="mt-2 h-4 w-4/5 max-w-xl" />
        <div className="mt-8 flex flex-wrap gap-2">
          {Array.from({ length: 6 }, (_, index) => (
            <SkeletonPulse key={index} className="h-9 w-28 rounded-full" />
          ))}
        </div>
      </div>
      <div className="border-t border-border pt-10">
        <SkeletonPulse className="h-8 w-full max-w-md" />
        <div className="mt-6 grid gap-2.5 md:grid-cols-5 md:items-end md:gap-3">
          {Array.from({ length: 5 }, (_, index) => (
            <SkeletonPulse key={index} className="h-20 rounded-xl md:h-36" />
          ))}
        </div>
        <SkeletonPulse className="mt-8 h-72 rounded-xl" />
      </div>
    </div>
  );
}
