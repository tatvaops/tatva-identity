export type AdminNavItem = {
  href: string;
  label: string;
  description: string;
  keywords?: readonly string[];
};

export type AdminNavGroup = {
  id: string;
  label: string | null;
  items: readonly AdminNavItem[];
};

/**
 * Operator IA: queues first, then directory (people → brands → projects → careers),
 * then network surfaces, then system. Flat `ADMIN_NAV` stays available for jump/search.
 */
export const ADMIN_NAV_GROUPS: readonly AdminNavGroup[] = [
  {
    id: "home",
    label: null,
    items: [{ href: "/admin", label: "Overview", description: "Command center — queues and health", keywords: ["home", "dashboard", "command"] }],
  },
  {
    id: "queues",
    label: "Needs action",
    items: [
      { href: "/admin/verifications", label: "Verifications", description: "File or review passport checks", keywords: ["passport", "identity", "approve"] },
      { href: "/admin/site-journals", label: "Site journals", description: "Review weekly execution diaries", keywords: ["journals", "diary", "publish"] },
      { href: "/admin/moderation", label: "Moderation", description: "Publish posts, hide rows, reports", keywords: ["reports", "posts", "feed"] },
      { href: "/admin/contacts", label: "Contacts / inbox", description: "Enquiries, messages and applications", keywords: ["inbox", "messages", "applications", "enquiries", "vendors"] },
    ],
  },
  {
    id: "directory",
    label: "Directory",
    items: [
      { href: "/admin/people", label: "People", description: "Passports, photos, flags and hide", keywords: ["passports", "profiles", "members"] },
      {
        href: "/admin/organisations",
        label: "Organisations / brands",
        description: "Companies, brands, media and credentials",
        keywords: ["brands", "companies", "orgs"],
      },
      { href: "/admin/projects", label: "Projects", description: "Covers, video and verification", keywords: ["sites", "builds"] },
      {
        href: "/admin/media-coverage",
        label: "Media coverage",
        description: "Missing or broken photos, logos and covers",
        keywords: ["images", "photos", "logos", "covers", "broken", "media"],
      },
      {
        href: "/admin/opportunities",
        label: "Careers / jobs",
        description: "Publish or close jobs and gigs",
        keywords: ["jobs", "gigs", "listings", "careers", "hiring"],
      },
    ],
  },
  {
    id: "network",
    label: "Network",
    items: [
      { href: "/admin/forums", label: "Forums", description: "Vantage thread mappings and AI source", keywords: ["vantage", "discuss", "threads", "mapping"] },
      { href: "/admin/activity", label: "Activity", description: "First-party events from the last 7 days", keywords: ["analytics", "events"] },
      { href: "/admin/growth", label: "Growth", description: "Weekly growth and totals since launch", keywords: ["metrics", "kpi", "signups", "trends", "weekly"] },
      { href: "/admin/audit", label: "Audit", description: "What operators changed", keywords: ["log", "history"] },
    ],
  },
  {
    id: "system",
    label: "System",
    items: [
      {
        href: "/admin/features",
        label: "Features",
        description: "Switch platform features on or off",
        keywords: ["flags", "toggles", "switches", "rollout", "kill switch"],
      },
      {
        href: "/admin/settings",
        label: "Settings",
        description: "Demo data, operators, TatvaOps and Vantage",
        keywords: ["env", "whatsapp", "otp", "credentials", "seed"],
      },
    ],
  },
];

export const ADMIN_NAV: readonly AdminNavItem[] = ADMIN_NAV_GROUPS.flatMap(
  (group): readonly AdminNavItem[] => group.items,
);
