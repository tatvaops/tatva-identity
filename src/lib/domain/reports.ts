/**
 * Content reports: the rules the app checks before calling the database, and
 * the copy it shows for each refusal. The database enforces the same rules
 * again in supabase/migrations/20261209170000_content_report_integrity.sql
 * (file_content_report / console_resolve_content_report).
 */
import { personPublicHref } from "@/lib/domain/identiti-routes";

export const REPORT_ENTITY_KINDS = ["post", "profile", "organisation", "job", "gig", "project"] as const;
export type ReportEntityKind = (typeof REPORT_ENTITY_KINDS)[number];

export const REPORT_REASON_MIN = 4;
export const REPORT_REASON_MAX = 280;

export const REPORT_STATUSES = ["open", "actioned", "dismissed"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export type ReportStatusFilter = ReportStatus | "all";

/** Kinds an operator can take down from the queue in one step. Projects are acted on by hand. */
export const REPORT_TAKEDOWN_KINDS: ReadonlySet<string> = new Set(["post", "profile", "organisation", "job", "gig"]);

export function isReportEntityKind(value: unknown): value is ReportEntityKind {
  return typeof value === "string" && (REPORT_ENTITY_KINDS as readonly string[]).includes(value);
}

/** What the member who filed a report sees for its status. */
export function reportStatusLabel(status: string) {
  if (status === "actioned") return "Action taken";
  if (status === "dismissed") return "Closed, no action";
  return "Open";
}

export function isReportResolution(value: unknown): value is "actioned" | "dismissed" {
  return value === "actioned" || value === "dismissed";
}

/** Same normalisation as the database: control characters and runs of whitespace become one space. */
export function normaliseReportReason(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
}

export function parseReportReason(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const value = normaliseReportReason(raw);
  if (value.length < REPORT_REASON_MIN) {
    return { ok: false, error: `Say why you are reporting this (at least ${REPORT_REASON_MIN} characters).` };
  }
  if (value.length > REPORT_REASON_MAX) {
    return { ok: false, error: `Keep the reason under ${REPORT_REASON_MAX} characters.` };
  }
  return { ok: true, value };
}

/** Member-facing copy for a refusal from file_content_report. */
export function reportRefusalMessage(reason: string | undefined): string {
  switch (reason) {
    case "auth":
      return "Sign in to report something.";
    case "unsupported_kind":
    case "not_found":
      return "That item is no longer available.";
    case "own_content":
      return "You cannot report your own content.";
    case "reason_required":
      return `Say why you are reporting this (at least ${REPORT_REASON_MIN} characters).`;
    case "reason_too_long":
      return `Keep the reason under ${REPORT_REASON_MAX} characters.`;
    case "rate_limited":
      return "You have sent a lot of reports in the last hour. Try again later.";
    default:
      return "Could not send that report. Try again.";
  }
}

/** Operator-facing copy for a refusal from console_resolve_content_report. */
export function reportResolutionRefusal(reason: string | undefined): string {
  switch (reason) {
    case "not_found":
      return "That report is no longer available.";
    case "not_open":
      return "This report is already closed. Reload the queue.";
    case "not_operator":
      return "This console is only for platform operators.";
    case "invalid_status":
      return "Choose actioned or dismissed.";
    default:
      return "Could not close that report. Try again.";
  }
}

/** Queue filter from a search param. Open reports are the default view. */
export function parseReportStatusFilter(raw: unknown): ReportStatusFilter {
  if (raw === "all") return "all";
  return (REPORT_STATUSES as readonly string[]).includes(raw as string) ? (raw as ReportStatus) : "open";
}

export type ReportTarget = {
  /** What the operator reads in the queue: a name, a title or the start of a post. */
  label: string;
  /** Public page, when there is one. */
  href: string | null;
  /** Console page for the record, when there is one. */
  adminHref: string | null;
  /** Already held by an operator (hidden, taken down). */
  held: boolean;
};

/** Raw columns the queue loads for each kind of target. */
export type ReportTargetRow = {
  id: string;
  name?: string | null;
  full_name?: string | null;
  handle?: string | null;
  occupation_mode?: string | null;
  slug?: string | null;
  title?: string | null;
  body?: string | null;
  author_profile_id?: string | null;
  admin_hidden?: boolean | null;
  hidden_at?: string | null;
};

function clip(text: string, max = 90) {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/** Turn a loaded row into what the operator sees; null row means the target is gone. */
export function reportTarget(kind: string, row: ReportTargetRow | null | undefined): ReportTarget {
  if (!row) return { label: "Removed or unavailable", href: null, adminHref: null, held: false };
  switch (kind) {
    case "post":
      return {
        label: clip(row.body || "Post"),
        href: null,
        adminHref: row.author_profile_id ? `/admin/people/${row.author_profile_id}` : null,
        held: Boolean(row.hidden_at),
      };
    case "profile":
      return {
        label: row.handle ? `${row.full_name || "Member"} (@${row.handle})` : row.full_name || "Member",
        href: row.handle ? personPublicHref(row.handle, row.occupation_mode) : null,
        adminHref: `/admin/people/${row.id}`,
        held: Boolean(row.admin_hidden),
      };
    case "organisation":
      return {
        label: row.name || "Organisation",
        href: row.slug ? `/companies/${row.slug}` : null,
        adminHref: `/admin/organisations/${row.id}`,
        held: Boolean(row.admin_hidden),
      };
    case "job":
      return { label: row.title || "Job", href: `/jobs/${row.id}`, adminHref: "/admin/opportunities", held: Boolean(row.admin_hidden) };
    case "gig":
      return { label: row.title || "Gig", href: `/gigs/${row.id}`, adminHref: "/admin/opportunities", held: Boolean(row.admin_hidden) };
    case "project":
      return {
        label: row.name || "Project",
        href: row.slug ? `/projects/${row.slug}` : null,
        adminHref: "/admin/projects",
        held: false,
      };
    default:
      return { label: "Unsupported target", href: null, adminHref: null, held: false };
  }
}
