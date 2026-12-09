import type { AdminStats } from "@/lib/admin/data";

export type AdminQueueItem = {
  id: string;
  label: string;
  count: number;
  href: string;
  cta: string;
  tone: "urgent" | "watch" | "default";
  body: string;
};

/** Deep-link into the contacts inbox section that actually has volume. */
export function contactsQueueHref(
  stats: Pick<AdminStats, "vendorContacts" | "jobApplications" | "gigApplications">,
): string {
  const vendors = stats.vendorContacts > 0;
  const jobs = stats.jobApplications > 0;
  const gigs = stats.gigApplications > 0;
  const kinds = Number(vendors) + Number(jobs) + Number(gigs);
  if (kinds === 1) {
    if (vendors) return "/admin/contacts?section=vendors#vendors";
    if (jobs) return "/admin/contacts?section=jobs#jobs";
    return "/admin/contacts?section=gigs#gigs";
  }
  return "/admin/contacts";
}

/** Operator-facing queues sorted by urgency (work to do before browsing totals). */
export function buildAdminQueues(stats: AdminStats): AdminQueueItem[] {
  const items: AdminQueueItem[] = [];
  if (stats.pendingVerifications > 0) {
    items.push({
      id: "verifications",
      label: "Verification requests",
      count: stats.pendingVerifications,
      href: "/admin/verifications",
      cta: "Review queue",
      tone: "urgent",
      body: "Oldest requests are listed first. Approve or decline with a note the member can read.",
    });
  }
  if (stats.pendingSiteJournals > 0) {
    items.push({
      id: "journals",
      label: "Site journals to publish",
      count: stats.pendingSiteJournals,
      href: "/admin/site-journals?status=pending_review",
      cta: "Open journals",
      tone: "urgent",
      body: "Draft and pending-review diaries need a one-click publish (with or without AI summary).",
    });
  }
  if (stats.openReports > 0) {
    items.push({
      id: "reports",
      label: "Open moderation reports",
      count: stats.openReports,
      href: "/admin/moderation",
      cta: "Triage reports",
      tone: "urgent",
      body: "Resolve or take down reported posts. Every action is audited.",
    });
  }
  const inbound = stats.vendorContacts + stats.jobApplications + stats.gigApplications;
  if (inbound > 0) {
    items.push({
      id: "contacts",
      label: "Vendor contacts & applications",
      count: inbound,
      href: contactsQueueHref(stats),
      cta: "View contacts",
      tone: "watch",
      body: "Messages, vendor requests, and job or gig applications waiting for operator awareness.",
    });
  }
  if (!stats.seedEnabled) {
    items.push({
      id: "demo-hidden",
      label: "Demonstration data hidden",
      count: 0,
      href: "/admin/settings#demo-data",
      cta: "Settings",
      tone: "default",
      body: "Seed profiles are off public directories. Turn them back on for demos from Settings.",
    });
  }
  return items;
}