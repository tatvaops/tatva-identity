import { Skeleton } from "@/components/ui/misc";

/** Team page placeholder: header, the four numbers, then two lists. */
export default function Loading() {
  return (
    <div className="content-wrap space-y-6 sm:space-y-8" aria-busy="true" aria-label="Loading the team">
      <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-3 sm:gap-4">
          <Skeleton className="size-14 rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-7 w-24" />
            <Skeleton className="h-4 w-64 max-w-[60vw]" />
          </div>
        </div>
        <div className="grid gap-2 sm:flex">
          <Skeleton className="h-11 w-full rounded-full sm:h-9 sm:w-32" />
          <Skeleton className="h-11 w-full rounded-full sm:h-9 sm:w-36" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <div key={key} className="space-y-2.5 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-6 w-10" />
          </div>
        ))}
      </div>
      {[0, 1].map((section) => (
        <div key={section} className="space-y-3">
          <Skeleton className="h-5 w-40" />
          <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white">
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                <Skeleton className="size-10 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-56 max-w-[55vw]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
