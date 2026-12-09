import { cn } from "@/lib/utils";

export function SkeletonPulse({ className }: Readonly<{ className?: string }>) {
  return <div className={cn("skeleton-shimmer rounded-md", className)} />;
}

/** One dense directory row — matches live DirectoryList rows, not hollow cards. */
export function DirectoryRowSkeleton() {
  return (
    <div className="flex min-h-[4.25rem] items-center gap-3 px-3.5 py-3 sm:gap-3.5 sm:px-4 sm:py-3.5" aria-hidden>
      <SkeletonPulse className="size-10 shrink-0 rounded-md" />
      <div className="min-w-0 flex-1 space-y-2">
        <SkeletonPulse className="h-4 w-2/5" />
        <SkeletonPulse className="h-3 w-3/5" />
      </div>
      <SkeletonPulse className="hidden h-3 w-12 sm:block" />
    </div>
  );
}

export function CardSkeleton() {
  return <DirectoryRowSkeleton />;
}

export function ProfileSkeleton() {
  return (
    <div className="space-y-0" aria-busy="true" aria-label="Loading profile">
      <SkeletonPulse className="h-28 w-full rounded-none sm:h-40" />
      <div className="border border-t-0 border-border bg-white px-5 py-5">
        <div className="flex gap-4">
          <SkeletonPulse className="-mt-12 size-20 rounded-md ring-2 ring-white sm:size-24" />
          <div className="flex-1 space-y-2 pt-2">
            <SkeletonPulse className="h-3 w-24" />
            <SkeletonPulse className="h-7 w-1/3" />
            <SkeletonPulse className="h-4 w-1/2" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 border-x border-b border-border sm:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="px-4 py-4">
            <SkeletonPulse className="h-3 w-16" />
            <SkeletonPulse className="mt-2 h-5 w-10" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CompanySkeleton() {
  return (
    <div className="space-y-0" aria-busy="true" aria-label="Loading organisation">
      <SkeletonPulse className="h-28 w-full rounded-none sm:h-40" />
      <div className="border border-t-0 border-border bg-white p-5">
        <SkeletonPulse className="h-3 w-28" />
        <SkeletonPulse className="mt-2 h-8 w-1/3" />
        <SkeletonPulse className="mt-3 h-4 w-2/3" />
        <div className="mt-6 space-y-0 overflow-hidden rounded-lg border border-border">
          <DirectoryRowSkeleton />
          <div className="border-t border-border">
            <DirectoryRowSkeleton />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProjectSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading project">
      <SkeletonPulse className="h-48 w-full rounded-none sm:h-64" />
      <SkeletonPulse className="h-3 w-24" />
      <SkeletonPulse className="h-8 w-1/2" />
      <SkeletonPulse className="h-16 w-full" />
    </div>
  );
}

export function JobSkeleton() {
  return <DirectoryRowSkeleton />;
}

export function FeedSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading feed">
      <SkeletonPulse className="h-14 w-full rounded-lg" />
      <div className="overflow-hidden rounded-lg border border-border bg-white">
        <DirectoryRowSkeleton />
        <div className="border-t border-border">
          <DirectoryRowSkeleton />
        </div>
        <div className="border-t border-border">
          <DirectoryRowSkeleton />
        </div>
      </div>
    </div>
  );
}

export function ConversationSkeleton() {
  return (
    <div
      className="grid h-[calc(100vh-12rem)] overflow-hidden rounded-lg border border-border bg-white lg:grid-cols-[300px_minmax(0,1fr)]"
      aria-busy="true"
      aria-label="Loading messages"
    >
      <div className="divide-y divide-border border-r border-border">
        <DirectoryRowSkeleton />
        <DirectoryRowSkeleton />
        <DirectoryRowSkeleton />
        <DirectoryRowSkeleton />
      </div>
      <div className="hidden space-y-3 p-5 lg:block">
        <SkeletonPulse className="h-5 w-40" />
        <SkeletonPulse className="ml-auto h-10 w-1/2" />
        <SkeletonPulse className="h-10 w-2/3" />
      </div>
    </div>
  );
}

export function NotificationSkeleton() {
  return (
    <div
      className="mx-auto max-w-2xl overflow-hidden rounded-lg border border-border bg-white"
      aria-busy="true"
      aria-label="Loading notifications"
    >
      <DirectoryRowSkeleton />
      <div className="border-t border-border">
        <DirectoryRowSkeleton />
      </div>
      <div className="border-t border-border">
        <DirectoryRowSkeleton />
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="overflow-hidden border border-border bg-white" aria-busy="true" aria-label="Loading table">
      <SkeletonPulse className="h-10 w-full rounded-none" />
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonPulse key={i} className="mt-px h-12 w-full rounded-none" />
      ))}
    </div>
  );
}

/** Dense list skeleton — one bordered stack of rows. */
export function DirectorySkeleton({ rows = 8 }: Readonly<{ rows?: number }>) {
  return (
    <div
      className="overflow-hidden rounded-lg border border-border bg-white"
      aria-busy="true"
      aria-label="Loading directory"
    >
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className={cn(i > 0 && "border-t border-border")}>
          <DirectoryRowSkeleton />
        </div>
      ))}
    </div>
  );
}

/** Matches filter sidebar + dense list on company and people directories. */
export function FilteredDirectorySkeleton() {
  return (
    <div
      className="grid min-w-0 gap-x-8 gap-y-5 lg:grid-cols-[260px_minmax(0,1fr)]"
      aria-busy="true"
      aria-label="Loading directory"
    >
      <div className="hidden space-y-4 rounded-lg border border-border bg-white p-4 lg:block">
        <SkeletonPulse className="h-3 w-20" />
        <SkeletonPulse className="h-11 w-full" />
        <SkeletonPulse className="h-3 w-16" />
        <SkeletonPulse className="h-11 w-full" />
        <SkeletonPulse className="h-11 w-full" />
      </div>
      <div className="min-w-0 space-y-3">
        <SkeletonPulse className="h-4 w-48" />
        <DirectorySkeleton />
      </div>
    </div>
  );
}

export function DirectoryPageSkeleton({ action }: Readonly<{ action?: boolean }>) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SkeletonPulse className="h-7 w-36" />
        {action ? <SkeletonPulse className="h-11 w-44 sm:h-10" /> : null}
      </div>
      <FilteredDirectorySkeleton />
    </div>
  );
}

export function SearchSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading search results">
      <SkeletonPulse className="h-11 w-full" />
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <SkeletonPulse key={i} className="h-8 w-20" />
        ))}
      </div>
      <SkeletonPulse className="h-4 w-32" />
      <DirectorySkeleton rows={6} />
    </div>
  );
}
