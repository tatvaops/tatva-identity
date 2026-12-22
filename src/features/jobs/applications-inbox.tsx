"use client";

import { useMemo, useState, type ReactNode } from "react";
import { EmptyState } from "@/components/states/empty-state";
import { MyApplicationsTable } from "@/features/jobs/applications-view";
import { applicationInboxCounts, filterApplications } from "@/lib/domain/application-inbox";
import { applicantStatusLabel } from "@/lib/domain/application-lifecycle";
import { cn } from "@/lib/utils";

type Row = {
  id: string;
  kind: "job" | "gig";
  title: string;
  href: string;
  status: string;
  createdAt: string;
  /** Facts from the opening itself (city, type, pay label). */
  meta?: string[];
  /** The opening has closed. */
  closed?: boolean;
};

export function ApplicationsInbox({ rows }: Readonly<{ rows: Row[] }>) {
  const [kind, setKind] = useState<"all" | "job" | "gig">("all");
  const [status, setStatus] = useState("all");
  const counts = useMemo(() => applicationInboxCounts(rows), [rows]);
  const visible = useMemo(() => filterApplications(rows, { kind, status }), [rows, kind, status]);
  const statuses = (Object.entries(counts.byStatus) as [string, number][]).filter(([, count]) => count > 0);
  const reset = () => {
    setKind("all");
    setStatus("all");
  };

  return (
    <div className="min-w-0 space-y-3">
      <div
        className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label="Filter applications"
      >
        <div className="flex min-w-max items-center gap-1.5 sm:min-w-0 sm:flex-wrap">
          <FilterChip active={kind === "all" && status === "all"} count={counts.total} onClick={reset}>
            All
          </FilterChip>
          {counts.jobs > 0 && counts.gigs > 0 ? (
            <>
              <FilterChip active={kind === "job" && status === "all"} count={counts.jobs} onClick={() => { setKind("job"); setStatus("all"); }}>
                Jobs
              </FilterChip>
              <FilterChip active={kind === "gig" && status === "all"} count={counts.gigs} onClick={() => { setKind("gig"); setStatus("all"); }}>
                Gigs
              </FilterChip>
            </>
          ) : null}
          {statuses.length > 1 ? <span className="mx-1 h-5 w-px shrink-0 bg-border" aria-hidden /> : null}
          {statuses.length > 1
            ? statuses.map(([value, count]) => (
                <FilterChip key={value} active={status === value} count={count} onClick={() => { setKind("all"); setStatus(value); }}>
                  {applicantStatusLabel(value)}
                </FilterChip>
              ))
            : null}
        </div>
      </div>
      <p className="text-[13px] tabular-nums text-muted-foreground" role="status">
        <span className="font-semibold text-foreground">{counts.active}</span> in progress of {counts.total} · newest first
      </p>
      {visible.length === 0 ? (
        <EmptyState
          title="Nothing in this filter"
          body="None of your applications has this status right now."
          action={
            <button
              type="button"
              onClick={reset}
              className="inline-flex min-h-11 items-center rounded-sm text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:min-h-0"
            >
              Show all applications
            </button>
          }
        />
      ) : (
        <MyApplicationsTable rows={visible} />
      )}
    </div>
  );
}

function FilterChip({
  active,
  count,
  onClick,
  children,
}: Readonly<{ active: boolean; count: number; onClick: () => void; children: ReactNode }>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none sm:min-h-9 sm:px-3",
        active
          ? "border-foreground bg-foreground font-medium text-white"
          : "border-border bg-white text-text-secondary hover:border-border-strong hover:text-foreground",
      )}
    >
      {children}
      <span className={cn("text-xs tabular-nums", active ? "text-white/75" : "text-muted-foreground")}>{count}</span>
    </button>
  );
}
