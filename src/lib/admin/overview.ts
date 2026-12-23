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

export type AdminForumHealth = {
  mappings: number;
  configured: boolean;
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

/** Prefer the emptiest directory create flow when the platform has no live rows yet. */
export function emptyDirectoryHref(stats: Pick<AdminStats, "people" | "organisations" | "projects" | "openJobs" | "openGigs">): string {
  if (stats.people === 0) return "/admin/people?create=1#admin-create";
  if (stats.organisations === 0) return "/admin/organisations?create=1#admin-create";
  if (stats.projects === 0) return "/admin/projects?create=1#admin-create";
  if (stats.openJobs + stats.openGigs === 0) return "/admin/opportunities?create=job#admin-create";
  return "/admin/people?create=1#admin-create";
}

function emptyDirectoryCount(stats: Pick<AdminStats, "people" | "organisations" | "projects" | "openJobs" | "openGigs">): number {
  return (
    Number(stats.people === 0) +
    Number(stats.organisations === 0) +
    Number(stats.projects === 0) +
    Number(stats.openJobs + stats.openGigs === 0)
  );
}

/** Operator-facing queues sorted by urgency (work to do before browsing totals). */
export function buildAdminQueues(
  stats: AdminStats,
  forum: AdminForumHealth = { mappings: stats.forumMappings, configured: true },
): AdminQueueItem[] {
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
      href: "/admin/site-journals?status=to_publish",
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
      label: "Inbox",
      count: inbound,
      href: contactsQueueHref(stats),
      cta: "View inbox",
      tone: "watch",
      // The count is every enquiry and application on record, not only unread ones, so the copy does not say "new".
      body: "Enquiries to organisations, and job or gig applications.",
    });
  }
  const emptyDirs = emptyDirectoryCount(stats);
  if (emptyDirs > 0) {
    items.push({
      id: "empty-dirs",
      label: "Empty directories",
      count: emptyDirs,
      href: emptyDirectoryHref(stats),
      cta: "Publish first records",
      tone: "watch",
      body: "People, brands, projects or open listings still have zero rows — seed the directory before demos.",
    });
  }
  if (stats.missingMedia > 0) {
    items.push({
      id: "missing-media",
      label: "Missing media",
      count: stats.missingMedia,
      // The report lists each record with its gap and an edit link; the People list would show only people.
      href: "/admin/media-coverage",
      cta: "Open media coverage",
      tone: "watch",
      body: "Visible people without a photo, organisations without a logo, or projects without a cover photo.",
    });
  }
  if (!forum.configured) {
    items.push({
      id: "forums-env",
      label: "Vantage Forums not configured",
      count: 0,
      href: "/admin/settings#vantage-forums",
      cta: "Check Settings",
      tone: "watch",
      body: "Public discussions stay off until the forum signing key is added to this deployment.",
    });
  } else if (forum.mappings === 0) {
    items.push({
      id: "forums-map",
      label: "No forum mappings",
      count: 0,
      href: "/admin/forums#mapping-form",
      cta: "Map a brand",
      tone: "default",
      body: "Keys are present but no brand or product is linked to a Vantage thread slug yet.",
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

export type AdminHealthChip = {
  id: string;
  label: string;
  value: string;
  href: string;
  ok: boolean;
};

/** Always-on health strip for seed, forums and media — not a work queue. */
export function buildAdminHealth(
  stats: AdminStats,
  forum: AdminForumHealth = { mappings: stats.forumMappings, configured: true },
): AdminHealthChip[] {
  const mediaGaps = `${stats.missingMedia} ${stats.missingMedia === 1 ? "record" : "records"}`;
  return [
    {
      id: "seed",
      label: "Demo data",
      value: stats.seedEnabled ? "Visible" : "Hidden",
      href: "/admin/settings#demo-data",
      ok: true,
    },
    {
      id: "forums",
      label: "Forums",
      value: !forum.configured ? "Keys missing" : forum.mappings > 0 ? `${forum.mappings} mapped` : "No mappings",
      href: forum.configured ? "/admin/forums" : "/admin/settings#vantage-forums",
      ok: forum.configured && forum.mappings > 0,
    },
    {
      id: "media",
      label: "Media gaps",
      value: stats.missingMedia > 0 ? mediaGaps : "Clear",
      href: "/admin/media-coverage",
      ok: stats.missingMedia === 0,
    },
    {
      id: "operators",
      label: "Operators",
      value: String(stats.operators),
      href: "/admin/settings#operators",
      ok: stats.operators > 0,
    },
  ];
}
