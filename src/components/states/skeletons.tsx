import { cn } from "@/lib/utils";

export function SkeletonPulse({ className }: Readonly<{ className?: string }>) {
  return <div className={cn("skeleton-shimmer rounded-md", className)} />;
}

/** One dense directory row — matches live DirectoryList rows, not hollow cards. */
export function DirectoryRowSkeleton() {
  return (
    <div
      className="flex min-h-16 items-center gap-3 px-3.5 py-3 sm:gap-3.5 sm:px-4 sm:py-3.5"
      aria-hidden
    >
      <SkeletonPulse className="size-11 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-2">
        <SkeletonPulse className="h-3.5 w-2/5 sm:h-4" />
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
      <SkeletonPulse className="h-24 w-full rounded-none sm:h-32 lg:h-40" />
      <div className="border border-t-0 border-border bg-white px-3.5 py-4 sm:px-6 sm:py-5">
        <div className="flex gap-3 sm:gap-4">
          <SkeletonPulse className="-mt-9 size-[88px] rounded-full ring-2 ring-white sm:-mt-11" />
          <div className="flex-1 space-y-2 pt-1.5 sm:pt-2">
            <SkeletonPulse className="h-3 w-24" />
            <SkeletonPulse className="h-6 w-1/3 sm:h-7" />
            <SkeletonPulse className="h-4 w-1/2" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 border-x border-b border-border sm:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="px-3.5 py-3 sm:px-4 sm:py-4">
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
      <SkeletonPulse className="h-24 w-full rounded-none sm:h-32 lg:h-40" />
      <div className="border border-t-0 border-border bg-white p-3.5 sm:p-4">
        <SkeletonPulse className="h-3 w-28" />
        <SkeletonPulse className="mt-2 h-7 w-1/3 sm:h-8" />
        <SkeletonPulse className="mt-2.5 h-4 w-2/3 sm:mt-3" />
        <div className="mt-4 space-y-0 overflow-hidden rounded-lg border border-border sm:mt-5">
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
    <div className="space-y-3 sm:space-y-4" aria-busy="true" aria-label="Loading project">
      <SkeletonPulse className="aspect-[16/10] w-full rounded-none sm:aspect-[16/9] sm:h-auto lg:aspect-[21/9]" />
      <SkeletonPulse className="h-3 w-24" />
      <SkeletonPulse className="h-7 w-1/2 sm:h-8" />
      <SkeletonPulse className="h-14 w-full sm:h-16" />
    </div>
  );
}

export function JobSkeleton() {
  return <DirectoryRowSkeleton />;
}

/** One feed post placeholder: avatar, name and time, two body lines and a media block. */
function FeedPostSkeleton() {
  return (
    <div className="surface-card p-4 sm:p-5" aria-hidden>
      <div className="flex items-start gap-3">
        <SkeletonPulse className="size-11 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-2 pt-0.5">
          <SkeletonPulse className="h-4 w-2/5" />
          <SkeletonPulse className="h-3 w-1/4" />
        </div>
      </div>
      <div className="mt-3.5 space-y-2">
        <SkeletonPulse className="h-3.5 w-full" />
        <SkeletonPulse className="h-3.5 w-4/5" />
      </div>
      <SkeletonPulse className="mt-3.5 aspect-[4/3] w-full rounded-lg sm:aspect-[16/10]" />
    </div>
  );
}

/** The feed column while it loads: the title, the composer row and two post cards. */
export function FeedSkeleton() {
  return (
    <div className="mx-auto w-full min-w-0 max-w-[640px]" aria-busy="true" aria-label="Loading feed">
      <div className="flex min-h-12 items-center pb-3 sm:pb-4" aria-hidden>
        <SkeletonPulse className="h-8 w-24" />
      </div>
      <div className="space-y-3 sm:space-y-3.5">
        <div className="surface-card p-3 sm:p-4" aria-hidden>
          <div className="flex items-center gap-3">
            <SkeletonPulse className="size-11 shrink-0 rounded-full" />
            <SkeletonPulse className="h-11 min-w-0 flex-1 rounded-full" />
          </div>
        </div>
        <FeedPostSkeleton />
        <FeedPostSkeleton />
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
      <div className="hidden space-y-2.5 p-3.5 sm:p-4 lg:block">
        <SkeletonPulse className="h-5 w-40" />
        <SkeletonPulse className="ml-auto h-9 w-1/2 sm:h-10" />
        <SkeletonPulse className="h-9 w-2/3 sm:h-10" />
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
      className="overflow-hidden rounded-xl border border-border bg-white shadow-[var(--shadow-card)]"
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
      className="grid min-w-0 gap-x-6 gap-y-4 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-y-5"
      aria-busy="true"
      aria-label="Loading directory"
    >
      <div className="hidden space-y-3.5 rounded-lg border border-border bg-white p-3.5 sm:p-4 lg:block">
        <SkeletonPulse className="h-3 w-20" />
        <SkeletonPulse className="h-11 w-full sm:h-10" />
        <SkeletonPulse className="h-3 w-16" />
        <SkeletonPulse className="h-11 w-full sm:h-10" />
        <SkeletonPulse className="h-11 w-full sm:h-10" />
      </div>
      <div className="min-w-0 space-y-2.5 sm:space-y-3">
        <SkeletonPulse className="h-4 w-48" />
        <DirectorySkeleton />
      </div>
    </div>
  );
}

/** Cover tiles used by the public project directory. */
export function ProjectGallerySkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading projects">
      <SkeletonPulse className="h-28 w-full rounded-2xl" />
      <div className="grid min-w-0 gap-x-6 gap-y-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <div className="hidden space-y-3 rounded-2xl border border-border bg-white p-4 lg:block">
          <SkeletonPulse className="h-3 w-16" />
          <SkeletonPulse className="h-10 w-full" />
          <SkeletonPulse className="h-10 w-full" />
          <SkeletonPulse className="h-10 w-full" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="overflow-hidden rounded-2xl border border-border bg-white">
              <SkeletonPulse className="aspect-[16/10] w-full rounded-none" />
              <div className="space-y-2 p-4">
                <SkeletonPulse className="h-3 w-24" />
                <SkeletonPulse className="h-4 w-3/4" />
                <SkeletonPulse className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Mirrors the compact page masthead: eyebrow, display title, one line, optional action. */
export function MastheadSkeleton({ action }: Readonly<{ action?: boolean }>) {
  return (
    <div className="flex flex-col gap-3.5 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between sm:pb-5" aria-hidden>
      <div className="min-w-0 flex-1 space-y-2.5">
        <SkeletonPulse className="h-3 w-24" />
        <SkeletonPulse className="h-8 w-56 max-w-full sm:h-10 sm:w-80" />
        <SkeletonPulse className="h-4 w-full max-w-md" />
      </div>
      {action ? <SkeletonPulse className="h-11 w-40 rounded-full sm:h-10" /> : null}
    </div>
  );
}

/** Neutral route-level fallback: masthead, toolbar and a dense list. Fits any network page. */
export function PageSkeleton() {
  return (
    <div className="space-y-4 sm:space-y-5" aria-busy="true" aria-label="Loading page">
      <MastheadSkeleton />
      <div className="flex gap-2">
        <SkeletonPulse className="h-11 min-w-0 flex-1 rounded-full sm:h-10 sm:max-w-sm" />
        <SkeletonPulse className="h-11 w-28 rounded-full sm:h-10" />
      </div>
      <DirectorySkeleton rows={6} />
    </div>
  );
}

export function DirectoryPageSkeleton({ action }: Readonly<{ action?: boolean }>) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading page">
      <MastheadSkeleton action={action} />
      <FilteredDirectorySkeleton />
    </div>
  );
}

export function SearchSkeleton() {
  return (
    <div className="space-y-4 sm:space-y-5" aria-busy="true" aria-label="Loading search results">
      <SkeletonPulse className="h-11 w-full sm:h-10" />
      <div className="flex flex-wrap gap-1.5 sm:gap-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <SkeletonPulse key={i} className="h-8 w-20" />
        ))}
      </div>
      <SkeletonPulse className="h-4 w-32" />
      <DirectorySkeleton rows={6} />
    </div>
  );
}
