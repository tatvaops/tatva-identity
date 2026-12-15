"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { MyApplicationsTable } from "@/features/jobs/applications-view";
import { applicationInboxCounts, filterApplications } from "@/lib/domain/application-inbox";
import { applicationStatusLabel } from "@/lib/domain/application-lifecycle";
import { cn } from "@/lib/utils";

type Row = {
  id: string;
  kind: "job" | "gig";
  title: string;
  href: string;
  status: string;
  createdAt: string;
};

const CHIP = "inline-flex min-h-9 items-center rounded-full border px-3 text-sm font-medium";

export function ApplicationsInbox({ rows }: Readonly<{ rows: Row[] }>) {
  const [kind, setKind] = useState<"all" | "job" | "gig">("all");
  const [status, setStatus] = useState("all");
  const counts = useMemo(() => applicationInboxCounts(rows), [rows]);
  const visible = useMemo(() => filterApplications(rows, { kind, status }), [rows, kind, status]);
  const statuses = (Object.entries(counts.byStatus) as [string, number][]).filter(([, count]) => count > 0);

  return (
    <div className="space-y-4">
      <p className="text-sm text-text-secondary">
        <span className="font-semibold text-foreground">{counts.active}</span> in progress · {counts.jobs} jobs · {counts.gigs} gigs
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter applications">
        <FilterChip active={kind === "all" && status === "all"} onClick={() => { setKind("all"); setStatus("all"); }}>
          All ({counts.total})
        </FilterChip>
        <FilterChip active={kind === "job" && status === "all"} onClick={() => { setKind("job"); setStatus("all"); }}>
          Jobs ({counts.jobs})
        </FilterChip>
        <FilterChip active={kind === "gig" && status === "all"} onClick={() => { setKind("gig"); setStatus("all"); }}>
          Gigs ({counts.gigs})
        </FilterChip>
        {statuses.map(([value, count]) => (
          <FilterChip key={value} active={status === value} onClick={() => { setKind("all"); setStatus(value); }}>
            {applicationStatusLabel(value)} ({count})
          </FilterChip>
        ))}
      </div>
      {visible.length === 0 ? (
        <EmptyState
          title="Nothing in this filter"
          body="Applications you send stay here with the status the organisation recorded."
          action={
            <Button asChild variant="outline">
              <Link href="/jobs">Browse jobs</Link>
            </Button>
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
  onClick,
  children,
}: Readonly<{ active: boolean; onClick: () => void; children: ReactNode }>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(CHIP, active ? "border-brand bg-secondary text-brand" : "border-border bg-white text-foreground")}
    >
      {children}
    </button>
  );
}
