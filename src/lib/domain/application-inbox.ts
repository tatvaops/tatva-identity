import { APPLICATION_STATUSES, normalizeApplicationStatus, type ApplicationStatus } from "./application-lifecycle";

export type ApplicationKindFilter = "all" | "job" | "gig";

export type ApplicationInboxRow = {
  kind: "job" | "gig";
  status: string;
};

const OPEN: ReadonlySet<ApplicationStatus> = new Set(["submitted", "reviewing", "shortlisted", "interview"]);

export function applicationInboxCounts(rows: readonly ApplicationInboxRow[]) {
  const byStatus = Object.fromEntries(APPLICATION_STATUSES.map((status) => [status, 0])) as Record<
    ApplicationStatus,
    number
  >;
  let jobs = 0;
  let gigs = 0;
  let active = 0;
  for (const row of rows) {
    const status = normalizeApplicationStatus(row.status);
    byStatus[status] += 1;
    if (row.kind === "gig") gigs += 1;
    else jobs += 1;
    if (OPEN.has(status)) active += 1;
  }
  return { total: rows.length, jobs, gigs, active, byStatus };
}

export function filterApplications<T extends ApplicationInboxRow>(
  rows: readonly T[],
  filter: { kind?: string; status?: string },
): T[] {
  const kind = filter.kind === "job" || filter.kind === "gig" ? filter.kind : "all";
  const status =
    filter.status && (APPLICATION_STATUSES as readonly string[]).includes(filter.status)
      ? (filter.status as ApplicationStatus)
      : "all";
  return rows.filter((row) => {
    if (kind !== "all" && row.kind !== kind) return false;
    if (status !== "all" && normalizeApplicationStatus(row.status) !== status) return false;
    return true;
  });
}
