import { ADMIN_NAV } from "@/lib/admin/nav";

export type AdminJumpGroup = "Go to" | "Publish" | "Queues" | "Settings" | "People" | "Organisations" | "Projects" | "Search";

export type AdminJumpItem = {
  id: string;
  label: string;
  hint?: string;
  href: string;
  group: AdminJumpGroup;
  keywords?: readonly string[];
};

export type AdminJumpChoices = {
  people: ReadonlyArray<{ id: string; full_name: string | null; handle: string | null }>;
  organisations: ReadonlyArray<{ id: string; name: string | null; slug: string | null }>;
  projects: ReadonlyArray<{ id: string; name: string | null; slug: string | null }>;
};

const QUICK_PUBLISH: ReadonlyArray<{ href: string; label: string; keywords: readonly string[] }> = [
  { href: "/admin/people?create=1#admin-create", label: "Add person", keywords: ["create", "new", "passport"] },
  {
    href: "/admin/organisations?create=1#admin-create",
    label: "Add organisation / brand",
    keywords: ["create", "new", "brand", "company"],
  },
  { href: "/admin/projects?create=1#admin-create", label: "Add project", keywords: ["create", "new"] },
  {
    href: "/admin/opportunities?create=job#admin-create",
    label: "Post job",
    keywords: ["create", "listing", "career", "careers"],
  },
  {
    href: "/admin/opportunities?create=gig#admin-create",
    label: "Post gig",
    keywords: ["create", "listing", "gig"],
  },
  { href: "/admin/moderation?create=1#admin-create", label: "Publish feed post", keywords: ["create", "new", "post", "feed"] },
  {
    href: "/admin/verifications?create=1#admin-create",
    label: "File verification",
    keywords: ["create", "review", "passport", "check"],
  },
  {
    href: "/admin/forums#mapping-form",
    label: "Map forum thread",
    keywords: ["create", "vantage", "discuss", "mapping"],
  },
];

const QUEUE_JUMPS: ReadonlyArray<{ href: string; label: string; keywords: readonly string[] }> = [
  { href: "/admin/verifications", label: "Pending verifications", keywords: ["queue", "approve", "decline"] },
  {
    href: "/admin/site-journals?status=to_publish",
    label: "Journals to publish",
    keywords: ["queue", "diary", "publish", "draft", "pending", "review"],
  },
  { href: "/admin/moderation", label: "Open moderation reports", keywords: ["queue", "reports", "takedown"] },
  { href: "/admin/contacts", label: "Contacts inbox", keywords: ["queue", "inbox", "messages"] },
  { href: "/admin/contacts?section=vendors#vendors", label: "Vendor contacts", keywords: ["queue", "vendor"] },
  { href: "/admin/contacts?section=jobs#jobs", label: "Job applications", keywords: ["queue", "careers", "apply"] },
  { href: "/admin/contacts?section=gigs#gigs", label: "Gig applications", keywords: ["queue", "apply"] },
  { href: "/admin/people?visibility=hidden", label: "Hidden people", keywords: ["queue", "hidden"] },
  { href: "/admin/organisations?visibility=hidden", label: "Hidden brands", keywords: ["queue", "hidden", "orgs"] },
  { href: "/admin/settings#demo-data", label: "Seed / demo data", keywords: ["queue", "seed", "health"] },
];

const SETTINGS_JUMPS: ReadonlyArray<{ href: string; label: string; keywords: readonly string[] }> = [
  {
    href: "/admin/settings#demo-data",
    label: "Toggle demonstration data",
    keywords: ["seed", "demo", "hide", "show"],
  },
  {
    href: "/admin/settings#access",
    label: "Access mode",
    keywords: ["platform_admin", "bootstrap", "open"],
  },
  {
    href: "/admin/settings#grant-operator",
    label: "Grant an operator",
    keywords: ["access", "admin", "handle"],
  },
  {
    href: "/admin/settings#whatsapp-otp",
    label: "WhatsApp / TatvaOps OTP",
    keywords: ["vision", "tatva", "sign-in", "otp", "tatvaops"],
  },
  {
    href: "/admin/settings#vantage-forums",
    label: "Vantage Forums status",
    keywords: ["discuss", "signing", "webhook"],
  },
  {
    href: "/admin/settings#operators",
    label: "Operator list",
    keywords: ["revoke", "access"],
  },
  {
    href: "/admin/settings#api-credentials",
    label: "Mint API credential",
    keywords: ["token", "webhook", "vantage"],
  },
  {
    href: "/admin/settings#scope",
    label: "What this console covers",
    keywords: ["vertex", "hire", "quote", "scope"],
  },
];

const SEARCH_TARGETS: ReadonlyArray<{ group: AdminJumpGroup; label: string; href: (q: string) => string }> = [
  { group: "Search", label: "Search people for", href: (q) => `/admin/people?q=${encodeURIComponent(q)}` },
  {
    group: "Search",
    label: "Search organisations for",
    href: (q) => `/admin/organisations?q=${encodeURIComponent(q)}`,
  },
  { group: "Search", label: "Search projects for", href: (q) => `/admin/projects?q=${encodeURIComponent(q)}` },
  {
    group: "Search",
    label: "Search verifications for",
    href: (q) => `/admin/verifications?q=${encodeURIComponent(q)}`,
  },
  {
    group: "Search",
    label: "Search jobs & gigs for",
    href: (q) => `/admin/opportunities?q=${encodeURIComponent(q)}`,
  },
  {
    group: "Search",
    label: "Search contacts for",
    href: (q) => `/admin/contacts?q=${encodeURIComponent(q)}`,
  },
  {
    group: "Search",
    label: "Search posts for",
    href: (q) => `/admin/moderation?q=${encodeURIComponent(q)}`,
  },
  {
    group: "Search",
    label: "Search site journals for",
    href: (q) => `/admin/site-journals?q=${encodeURIComponent(q)}`,
  },
  {
    group: "Search",
    label: "Search forums for",
    href: () => `/admin/forums`,
  },
  {
    group: "Search",
    label: "Search audit for",
    href: (q) => `/admin/audit?q=${encodeURIComponent(q)}`,
  },
  {
    group: "Search",
    label: "Search activity for",
    href: (q) => `/admin/activity?q=${encodeURIComponent(q)}`,
  },
];

/** Static sections and one-click publish paths every operator can jump to. */
export function buildAdminJumpBaseItems(): AdminJumpItem[] {
  const pages: AdminJumpItem[] = ADMIN_NAV.map((item) => ({
    id: `nav:${item.href}`,
    label: item.label,
    hint: item.description,
    href: item.href,
    group: "Go to",
    keywords: [item.href.replace("/admin/", ""), item.description, ...(item.keywords ?? [])],
  }));
  const publish: AdminJumpItem[] = QUICK_PUBLISH.map((item) => ({
    id: `publish:${item.href}`,
    label: item.label,
    href: item.href,
    group: "Publish",
    keywords: item.keywords,
  }));
  const queues: AdminJumpItem[] = QUEUE_JUMPS.map((item) => ({
    id: `queue:${item.href}`,
    label: item.label,
    href: item.href,
    group: "Queues",
    keywords: item.keywords,
  }));
  const settings: AdminJumpItem[] = SETTINGS_JUMPS.map((item) => ({
    id: `settings:${item.href}`,
    label: item.label,
    href: item.href,
    group: "Settings",
    keywords: item.keywords,
  }));
  return [...pages, ...publish, ...queues, ...settings];
}

/** People, organisations and projects from the shared admin picker lists. */
export function buildAdminJumpRecordItems(choices: AdminJumpChoices): AdminJumpItem[] {
  const people: AdminJumpItem[] = choices.people.map((row) => ({
    id: `person:${row.id}`,
    label: row.full_name?.trim() || "Person",
    hint: row.handle ? `@${row.handle}` : undefined,
    href: `/admin/people/${row.id}`,
    group: "People",
    keywords: [row.handle ?? "", row.id],
  }));
  const organisations: AdminJumpItem[] = choices.organisations.map((row) => ({
    id: `org:${row.id}`,
    label: row.name?.trim() || "Organisation",
    hint: row.slug ? `/${row.slug}` : undefined,
    href: `/admin/organisations/${row.id}`,
    group: "Organisations",
    keywords: [row.slug ?? "", row.id, "brand"],
  }));
  const projects: AdminJumpItem[] = choices.projects.map((row) => ({
    id: `project:${row.id}`,
    label: row.name?.trim() || "Project",
    hint: row.slug ? `/${row.slug}` : undefined,
    href: `/admin/projects?q=${encodeURIComponent(row.name?.trim() || row.slug || "")}`,
    group: "Projects",
    keywords: [row.slug ?? "", row.id],
  }));
  return [...people, ...organisations, ...projects];
}

/** When the operator types a free query, offer list searches that keep going past the picker cap. */
export function buildAdminJumpSearchItems(query: string): AdminJumpItem[] {
  const term = query.trim().slice(0, 120);
  if (term.length < 2) return [];
  return SEARCH_TARGETS.map((target) => ({
    id: `search:${target.label}:${term.toLowerCase()}`,
    label: `${target.label} “${term}”`,
    href: target.href(term),
    group: "Search" as const,
    keywords: [term],
  }));
}

function haystack(item: AdminJumpItem): string {
  return [item.label, item.hint ?? "", ...(item.keywords ?? [])].join(" ").toLowerCase();
}

/** Case-insensitive match: every whitespace token in the query must appear somewhere on the item. */
export function filterAdminJumpItems(items: readonly AdminJumpItem[], query: string): AdminJumpItem[] {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
  if (tokens.length === 0) return [...items];
  return items.filter((item) => {
    const text = haystack(item);
    return tokens.every((token) => text.includes(token));
  });
}

export const ADMIN_JUMP_GROUP_ORDER: readonly AdminJumpGroup[] = [
  "Search",
  "Go to",
  "Queues",
  "Publish",
  "Settings",
  "People",
  "Organisations",
  "Projects",
];
