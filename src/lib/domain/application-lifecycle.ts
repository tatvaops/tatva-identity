export const APPLICATION_STATUSES = [
  "submitted",
  "reviewing",
  "shortlisted",
  "interview",
  "accepted",
  "rejected",
  "withdrawn",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** Operator switch: the employer's applicant pipeline and the owner's "Manage listing" panel. */
export const HIRING_PIPELINE_FEATURE = "posting-hiring-pipeline";
/** Operator switch: the applicant's grouped tracker at /applications. */
export const APPLICATIONS_TRACKER_FEATURE = "posting-applications-tracker";

const LEGACY: Record<string, ApplicationStatus> = {
  hired: "accepted",
  pending: "submitted",
  selected: "accepted",
  reviewed: "reviewing",
};

const LABELS: Record<ApplicationStatus, string> = {
  submitted: "Applied",
  reviewing: "Reviewed",
  shortlisted: "Shortlisted",
  interview: "Interview",
  accepted: "Selected",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

export function normalizeApplicationStatus(status: string): ApplicationStatus {
  if ((APPLICATION_STATUSES as readonly string[]).includes(status)) return status as ApplicationStatus;
  return LEGACY[status] ?? "submitted";
}

export function applicationStatusLabel(status: string) {
  return LABELS[normalizeApplicationStatus(status)];
}

/**
 * The applicant's own wording. An employer "rejects"; the person who applied
 * reads that their application was not taken forward.
 */
export function applicantStatusLabel(status: string) {
  const current = normalizeApplicationStatus(status);
  return current === "rejected" ? "Not taken forward" : LABELS[current];
}

const TERMINAL: ReadonlySet<ApplicationStatus> = new Set(["accepted", "rejected", "withdrawn"]);

export function canOperatorTransition(from: string, to: string) {
  const current = normalizeApplicationStatus(from);
  const next = normalizeApplicationStatus(to);
  if (current === next) return true;
  if (TERMINAL.has(current)) return false;
  if (next === "withdrawn") return false;
  return true;
}

export function canApplicantWithdraw(status: string) {
  const current = normalizeApplicationStatus(status);
  return current === "submitted" || current === "reviewing" || current === "shortlisted" || current === "interview";
}

export function operatorApplicationStatuses(kind: "job" | "gig"): ApplicationStatus[] {
  void kind;
  return ["submitted", "reviewing", "shortlisted", "interview", "accepted", "rejected"];
}

export function canApplyToListing(input: { closedAt?: string | null; seats?: number | null; exists?: boolean }) {
  if (input.exists === false) return false;
  if (input.closedAt) return false;
  if (input.seats === 0) return false;
  return true;
}

export function applicantMaySetStatus(nextStatus: string) {
  return nextStatus === "withdrawn";
}

/* ------------------------------------------------------------ pipeline */

/** The forward pipeline, in order. Rejected and withdrawn end an application off this line. */
export const APPLICATION_PIPELINE: readonly ApplicationStatus[] = [
  "submitted",
  "reviewing",
  "shortlisted",
  "interview",
  "accepted",
];

/** Selected, rejected and withdrawn: nothing moves an application out of them. */
export function isFinalApplicationStatus(status: string) {
  return TERMINAL.has(normalizeApplicationStatus(status));
}

/** 1-based position on the pipeline ("Stage 3 of 5"); null once rejected or withdrawn. */
export function applicationStageNumber(status: string): number | null {
  const index = APPLICATION_PIPELINE.indexOf(normalizeApplicationStatus(status));
  return index === -1 ? null : index + 1;
}

/** Moves that end an application for good. They are confirmed before they are saved. */
export function confirmsApplicationMove(to: string) {
  const next = normalizeApplicationStatus(to);
  return next === "accepted" || next === "rejected";
}

export type ApplicationStep = {
  status: ApplicationStatus;
  /** Button or menu wording. */
  label: string;
  /** Ends the application, so it is confirmed first. */
  final: boolean;
};

/** Verbs for the one primary button, keyed by the stage it moves to. */
const NEXT_STEP_LABEL: Partial<Record<ApplicationStatus, string>> = {
  reviewing: "Mark reviewed",
  shortlisted: "Shortlist",
  // Moving to Interview books nothing: it records the stage and the applicant sees it.
  interview: "Move to interview",
  accepted: "Select",
};

/** The single next step for the employer's primary button. Null when the application has ended. */
export function nextApplicationStage(status: string): ApplicationStep | null {
  const current = normalizeApplicationStatus(status);
  if (TERMINAL.has(current)) return null;
  const next = APPLICATION_PIPELINE[APPLICATION_PIPELINE.indexOf(current) + 1];
  if (!next) return null;
  return { status: next, label: NEXT_STEP_LABEL[next] ?? LABELS[next], final: confirmsApplicationMove(next) };
}

/**
 * Every other stage the employer may move this application to (the "Move to"
 * menu), in pipeline order with Rejected last. Empty once it has ended.
 */
export function applicationMoveOptions(status: string): ApplicationStep[] {
  const current = normalizeApplicationStatus(status);
  return operatorApplicationStatuses("job")
    .filter((to) => to !== current && canOperatorTransition(current, to))
    .map((to) => ({ status: to, label: LABELS[to], final: confirmsApplicationMove(to) }));
}

export type ApplicationStageCounts = {
  total: number;
  /** Still moving: applied, reviewed, shortlisted or at interview. */
  active: number;
  byStatus: Record<ApplicationStatus, number>;
};

/** Applications per stage, counted from the rows themselves. Legacy values fold into today's stages. */
export function countApplicationStages(statuses: readonly string[]): ApplicationStageCounts {
  const byStatus = Object.fromEntries(APPLICATION_STATUSES.map((status) => [status, 0])) as Record<ApplicationStatus, number>;
  let active = 0;
  for (const raw of statuses) {
    const status = normalizeApplicationStatus(raw);
    byStatus[status] += 1;
    if (!TERMINAL.has(status)) active += 1;
  }
  return { total: statuses.length, active, byStatus };
}

export type ApplicationStageTab = { key: "all" | ApplicationStatus; label: string; count: number };

/**
 * Stage tabs for the employer's applicant list: All, the five pipeline stages
 * and Rejected (zero counts included, so the pipeline reads in order), plus
 * Withdrawn only once someone has withdrawn.
 */
export function applicationStageTabs(counts: ApplicationStageCounts): ApplicationStageTab[] {
  const tabs: ApplicationStageTab[] = [{ key: "all", label: "All", count: counts.total }];
  for (const status of [...APPLICATION_PIPELINE, "rejected", "withdrawn"] as const) {
    const count = counts.byStatus[status];
    if (status === "withdrawn" && count === 0) continue;
    tabs.push({ key: status, label: LABELS[status], count });
  }
  return tabs;
}

/** "Applied 1 · Shortlisted 2": the stages that hold someone, in pipeline order. */
export function applicationStageSummary(counts: ApplicationStageCounts): string {
  return applicationStageTabs(counts)
    .filter((tab) => tab.key !== "all" && tab.count > 0)
    .map((tab) => `${tab.label} ${tab.count}`)
    .join(" · ");
}

export type ApplicationViewer = "applicant" | "organisation";

export type ApplicationOutcome = {
  tone: "success" | "muted";
  /** Short status label for a chip. */
  label: string;
  /** One sentence, worded for whoever is reading. */
  sentence: string;
};

/** How an ended application reads, for the applicant or for the employer. Null while it is still open. */
export function applicationOutcome(status: string, viewer: ApplicationViewer): ApplicationOutcome | null {
  const current = normalizeApplicationStatus(status);
  const applicant = viewer === "applicant";
  if (current === "accepted") {
    return {
      tone: "success",
      label: LABELS.accepted,
      sentence: applicant ? "Selected by the employer." : "This applicant was selected.",
    };
  }
  if (current === "rejected") {
    return {
      tone: "muted",
      label: applicant ? "Not taken forward" : LABELS.rejected,
      sentence: applicant ? "Not taken forward by the employer." : "This application was not taken forward.",
    };
  }
  if (current === "withdrawn") {
    return {
      tone: "muted",
      label: LABELS.withdrawn,
      sentence: applicant ? "You withdrew this application." : "The applicant withdrew this application.",
    };
  }
  return null;
}

export type TrackerGroup = "active" | "closed";

/**
 * Where an application sits in the applicant's tracker. It is closed once it
 * has ended, once its opening closed to new applicants (the card still says the
 * employer can move it), or once the opening is no longer available. An opening
 * that could not be read says nothing, so then the status alone decides.
 */
export function applicationTrackerGroup(input: {
  status: string;
  openingClosed?: boolean;
  openingGone?: boolean;
}): TrackerGroup {
  if (isFinalApplicationStatus(input.status)) return "closed";
  if (input.openingClosed || input.openingGone) return "closed";
  return "active";
}

/* --------------------------------------------------------------- dates */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
/** India Standard Time is UTC+5:30 all year (no daylight saving), so a fixed offset is exact. */
const IST_OFFSET_MS = 330 * 60 * 1000;

/**
 * "15 Dec 2026" on the India calendar. Computed without the runtime's time zone
 * or locale data, so the server render and the browser always print the same
 * text (no hydration mismatch). Null for a missing or unreadable value.
 */
export function formatApplicationDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return null;
  const local = new Date(time + IST_OFFSET_MS);
  return `${local.getUTCDate()} ${MONTHS[local.getUTCMonth()]} ${local.getUTCFullYear()}`;
}
