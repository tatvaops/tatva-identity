import { z } from "zod";
import { isOwnObjectPath } from "@/lib/media/upload-rules";

export const JOURNAL_STATUSES = ["draft", "pending_review", "published", "archived"] as const;
export type JournalStatus = (typeof JOURNAL_STATUSES)[number];

export const JOURNAL_HEALTH = ["stable", "watch_procurement", "delay_risk", "stabilized"] as const;
export type JournalHealth = (typeof JOURNAL_HEALTH)[number];

export const JOURNAL_VISIBILITY = ["public", "unlisted", "private"] as const;
export type JournalVisibility = (typeof JOURNAL_VISIBILITY)[number];

export const MODERATION_STATUSES = ["clean", "flagged", "restricted"] as const;
export type ModerationStatus = (typeof MODERATION_STATUSES)[number];

export const ENTRY_TYPES = [
  "Execution Update",
  "Procurement Insight",
  "Labor Update",
  "Vendor Change",
  "Risk Alert",
  "Milestone",
  "Cost Change",
  "Material Delivery",
  "AI Observation",
  "Field Note",
] as const;
export type JournalEntryType = (typeof ENTRY_TYPES)[number];

/** Entry types a member may choose. "AI Observation" is reserved for operator-published, labelled AI text. */
export const MEMBER_ENTRY_TYPES = ENTRY_TYPES.filter((type) => type !== "AI Observation") as Exclude<JournalEntryType, "AI Observation">[];

export const RISK_LEVELS = ["low", "medium", "high"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const HEALTH_UI = ["stable", "watch", "risk"] as const;
export type HealthUi = (typeof HEALTH_UI)[number];

export function mapHealthToUi(health: string): HealthUi {
  if (health === "watch_procurement") return "watch";
  if (health === "delay_risk") return "risk";
  return "stable";
}

export function progressPercent(week: number) {
  if (!Number.isFinite(week) || week < 1) return 0;
  return Math.min(100, Math.round(week * 4));
}

export function timelineStage(week: number, health: HealthUi) {
  if (health === "risk") return "Delay watch";
  if (health === "watch") return "Procurement watch";
  if (week >= 20) return "Finishes";
  if (week >= 8) return "Structure";
  return "Mobilisation";
}

export const journalMediaSchema = z.object({
  type: z.enum(["image", "video"]),
  url: z.string().trim().min(1).max(2000),
  caption: z.string().trim().max(300).optional(),
});

export const createSiteJournalSchema = z.object({
  title: z.string().trim().min(3).max(300),
  description: z.string().trim().max(10000).optional().or(z.literal("")),
  cover_media: z.string().trim().max(2000).optional().or(z.literal("")),
  project_type: z.string().trim().max(120).optional().or(z.literal("")),
  city: z.string().trim().max(80).optional().or(z.literal("")),
  region: z.string().trim().max(80).optional().or(z.literal("")),
  budget_range: z.string().trim().max(80).optional().or(z.literal("")),
  timeline_start_date: z.string().trim().min(8),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  visibility: z.enum(JOURNAL_VISIBILITY).optional(),
});

/** Media sent by a member. The type is re-derived from the stored file on the server. */
export const journalMediaInputSchema = z.object({
  type: z.enum(["image", "video"]).optional(),
  url: z.string().trim().min(1).max(2000),
  caption: z.string().trim().max(300).optional(),
});

/**
 * What a member may write on a weekly entry. AI-labelled text (ai_insight) and
 * discussion references are operator-only and are not accepted here; the
 * database rejects them as well.
 */
export const createSiteJournalEntrySchema = z.object({
  week_number: z.coerce.number().int().min(1).max(500),
  entry_type: z.enum(MEMBER_ENTRY_TYPES as [Exclude<JournalEntryType, "AI Observation">, ...Exclude<JournalEntryType, "AI Observation">[]]),
  title: z.string().trim().min(3).max(300),
  content: z.string().trim().min(3).max(20000),
  media: z.array(journalMediaInputSchema).max(12).optional(),
  location_context: z
    .object({
      city: z.string().trim().max(80).optional(),
      region: z.string().trim().max(80).optional(),
      area: z.string().trim().max(80).optional(),
    })
    .optional(),
  risk_level: z.enum(RISK_LEVELS).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
});

/** Editing an entry accepts exactly what creating one does. */
export const updateSiteJournalEntrySchema = createSiteJournalEntrySchema;

const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));

/** Descriptive fields an owner may change while the journal is a draft or in review. */
export const updateSiteJournalSchema = z.object({
  title: z.string().trim().min(3).max(300),
  description: optionalText(10000),
  cover_media: optionalText(2000),
  project_type: optionalText(120),
  city: optionalText(80),
  region: optionalText(80),
  budget_range: optionalText(80),
  timeline_start_date: z.string().trim().min(8).max(10),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  visibility: z.enum(JOURNAL_VISIBILITY),
});

export const inviteContributorSchema = z.object({
  handle: z.string().trim().min(1).max(200),
  role: optionalText(80),
});

/** A calendar date written as YYYY-MM-DD (what a date input sends). */
export function isIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Accepts a handle typed with or without "@", or a pasted profile link, and
 * returns the bare lower-case handle, or null when it cannot be one.
 */
export function normalizeInviteHandle(raw: string): string | null {
  let value = raw.trim();
  const fromLink = /\/(?:professionals|gig-workers|people|passport)\/([^/?#\s]+)/i.exec(value);
  if (fromLink) {
    try {
      value = decodeURIComponent(fromLink[1]);
    } catch {
      return null;
    }
  }
  value = value.replace(/^@/, "").toLowerCase();
  return /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(value) ? value : null;
}

/** Uploaded files keep their real kind in the extension (see upload-rules). */
export function mediaTypeForPath(path: string): JournalMedia["type"] {
  return /\.(mp4|webm)$/i.test(path) ? "video" : "image";
}

/** Is this a journal photo or video the given person uploaded through the app? */
export function isOwnJournalUpload(userId: string, path: string) {
  return path.startsWith(`${userId}/journal-`) && isOwnObjectPath(userId, path, "public");
}

/**
 * Validates the media list of an entry. New items must be the author's own
 * journal uploads; items already on the entry (when editing) may stay. Types
 * are derived from the file, never taken from the browser.
 */
export function prepareEntryMedia(
  items: Array<z.infer<typeof journalMediaInputSchema>>,
  context: { userId: string; existing?: JournalMedia[] },
): { ok: true; media: JournalMedia[] } | { ok: false; error: string } {
  if (items.length > 12) return { ok: false, error: "Attach up to 12 photos or videos." };
  const existing = new Map((context.existing ?? []).map((item) => [item.url, item]));
  const seen = new Set<string>();
  const media: JournalMedia[] = [];
  for (const item of items) {
    const url = item.url.trim();
    if (seen.has(url)) continue;
    seen.add(url);
    const caption = item.caption?.trim() ? item.caption.trim().slice(0, 300) : undefined;
    const kept = existing.get(url);
    if (kept) {
      media.push({ type: kept.type, url, ...(caption ? { caption } : {}) });
      continue;
    }
    if (!isOwnJournalUpload(context.userId, url)) {
      return { ok: false, error: "Attach photos or videos uploaded from this device." };
    }
    media.push({ type: mediaTypeForPath(url), url, ...(caption ? { caption } : {}) });
  }
  return { ok: true, media };
}

/** A cover is empty, unchanged, an https image link, or the owner's own journal upload. */
export function coverMediaAcceptable(value: string, context: { userId: string; current?: string | null }) {
  const cover = value.trim();
  if (!cover || cover === (context.current ?? "")) return true;
  if (isOwnJournalUpload(context.userId, cover)) return true;
  try {
    const url = new URL(cover);
    return url.protocol === "https:" && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export const createFieldNoteSchema = z.object({
  content: z.string().trim().min(1).max(2000),
  parent_comment_id: z.uuid().nullable().optional(),
  author_name: z.string().trim().max(120).optional(),
});

export function sanitizeJournalSearchTerm(query: string) {
  return query
    .replace(/[^a-zA-Z0-9@_\-\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

export const adminJournalPatchSchema = z.object({
  status: z.enum(JOURNAL_STATUSES).optional(),
  featured: z.boolean().optional(),
  health_status: z.enum(JOURNAL_HEALTH).optional(),
  moderation_status: z.enum(MODERATION_STATUSES).optional(),
  ai_summary: z.string().trim().max(4000).optional(),
});

export const adminEntryPatchSchema = z.object({
  moderation_status: z.enum(MODERATION_STATUSES).optional(),
  ai_insight: z.string().trim().max(4000).optional(),
  risk_level: z.enum(RISK_LEVELS).optional(),
});

export type JournalMedia = z.infer<typeof journalMediaSchema>;

export type SiteJournalTimelineEntry = {
  id: string;
  weekNumber: number;
  entryType: string;
  title: string;
  content: string;
  media: JournalMedia[];
  locationContext: { city?: string; region?: string; area?: string };
  riskLevel: RiskLevel;
  tags: string[];
  aiInsight: string | null;
  relatedDiscussionIds: string[];
  createdBy: string;
  createdAt: string;
  fieldNoteCount: number;
  /** The viewer wrote this entry and the journal is not archived. */
  canEdit: boolean;
  /** The viewer wrote this entry or owns the journal, and the journal is not archived. */
  canDelete: boolean;
};

export const CONTRIBUTOR_STATUSES = ["invited", "accepted"] as const;
export type ContributorStatus = (typeof CONTRIBUTOR_STATUSES)[number];

export type JournalContributorRow = {
  profile_id: string;
  role: string | null;
  badge: string | null;
  status: ContributorStatus;
  created_at: string;
};

export type JournalPerson = { name: string; badge?: string | null; href?: string | null };

export type JournalViewerRole = "owner" | "contributor" | "invited" | "none";

export type JournalContributorView = {
  name: string;
  badge: string;
  identityKey: string;
  role: string | null;
  href: string | null;
};

export type JournalInvitationView = {
  name: string;
  identityKey: string;
  role: string | null;
  invitedAt: string;
  href: string | null;
};

/** One of the signed-in member's own journals (owned or contributed to), any status. */
export type MyJournalItem = {
  id: string;
  slug: string;
  title: string;
  status: JournalStatus;
  visibility: JournalVisibility;
  moderationStatus: ModerationStatus;
  role: "owner" | "contributor";
  city: string;
  updatedAt: string;
};

/** A pending invitation for the signed-in member. */
export type MyJournalInvitation = {
  journalId: string;
  slug: string;
  title: string;
  status: JournalStatus;
  ownerName: string;
  role: string | null;
  invitedAt: string;
};

export type SiteJournalProject = {
  id: string;
  slug: string;
  title: string;
  city: string;
  region: string;
  marketType: string;
  projectType: string;
  budgetRange: string;
  timeline: { started: string; week: number; progressPercent: number; stage: string };
  leadContributor: { name: string; identityKey: string; badge: string };
  /** The owner and accepted contributors. */
  contributors: JournalContributorView[];
  /** Open invitations: filled for the owner only. */
  invitations: JournalInvitationView[];
  viewerRole: JournalViewerRole;
  health: HealthUi;
  status: JournalStatus;
  visibility: JournalVisibility;
  featured: boolean;
  ownerId: string;
  aiRiskPulse: string;
  /** Operator-published AI-assisted summary only. Empty when none has been published. */
  aiSummary: string;
  /** The owner's own description, never shown under an AI label. */
  description: string;
  procurementSignal: string;
  executionStatus: string;
  weatherRisk: string;
  activeDiscussionCount: number;
  updatePreview: string;
  mediaCover: string;
  /** The cover exactly as stored (empty when none), for the edit form. */
  coverMedia: string;
  tags: string[];
  relatedExperts: string[];
  similarProjects: string[];
  recommendations: string[];
  timelineEntries: SiteJournalTimelineEntry[];
  /** The viewer may add weekly entries (owner or accepted contributor, journal open). */
  canEdit: boolean;
  /** The owner may change descriptive fields (draft or in review). */
  canEditDetails: boolean;
  /** The owner may delete the journal (draft only). */
  canDelete: boolean;
  /** The owner may invite and remove contributors (not archived). */
  canManageContributors: boolean;
};

export type SiteJournalRow = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  cover_media: string | null;
  project_type: string | null;
  city: string | null;
  region: string | null;
  budget_range: string | null;
  timeline_start_date: string;
  status: JournalStatus;
  health_status: JournalHealth;
  owner_id: string;
  tags: string[] | null;
  visibility: JournalVisibility;
  ai_summary: string | null;
  featured: boolean;
  moderation_status: ModerationStatus;
  created_at: string;
  updated_at?: string;
};

export type SiteJournalEntryRow = {
  id: string;
  journal_id: string;
  week_number: number;
  entry_type: string;
  title: string;
  content: string;
  media: unknown;
  location_city: string | null;
  location_region: string | null;
  location_area: string | null;
  risk_level: RiskLevel;
  tags: string[] | null;
  ai_insight: string | null;
  related_discussion_ids: string[] | null;
  created_by: string;
  moderation_status: ModerationStatus;
  created_at: string;
};

export type FieldNoteView = {
  id: string;
  author_name: string;
  content: string;
  identity_key: string;
  created_at: string;
  deleted: boolean;
  replies: FieldNoteView[];
};

function asMedia(value: unknown): JournalMedia[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const parsed = journalMediaSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

export function canEditJournalDetails(status: JournalStatus) {
  return status === "draft" || status === "pending_review";
}

export function canDeleteJournal(status: JournalStatus) {
  return status === "draft";
}

/** Entries may be corrected or removed until an operator archives the journal. */
export function canChangeEntries(status: JournalStatus) {
  return status !== "archived";
}

export function entryPermissions(input: {
  viewerId?: string | null;
  authorId: string;
  ownerId: string;
  status: JournalStatus;
}): { canEdit: boolean; canDelete: boolean } {
  const { viewerId, authorId, ownerId, status } = input;
  if (!viewerId || !canChangeEntries(status)) return { canEdit: false, canDelete: false };
  return { canEdit: viewerId === authorId, canDelete: viewerId === authorId || viewerId === ownerId };
}

export function journalViewerRole(input: {
  viewerId?: string | null;
  ownerId: string;
  contributors: Pick<JournalContributorRow, "profile_id" | "status">[];
}): JournalViewerRole {
  const { viewerId, ownerId, contributors } = input;
  if (!viewerId) return "none";
  if (viewerId === ownerId) return "owner";
  const row = contributors.find((item) => item.profile_id === viewerId);
  if (row?.status === "accepted") return "contributor";
  if (row?.status === "invited") return "invited";
  return "none";
}

export function toTimelineEntry(row: SiteJournalEntryRow, fieldNoteCount = 0): SiteJournalTimelineEntry {
  return {
    id: row.id,
    weekNumber: row.week_number,
    entryType: row.entry_type,
    title: row.title,
    content: row.content,
    media: asMedia(row.media),
    locationContext: {
      city: row.location_city ?? undefined,
      region: row.location_region ?? undefined,
      area: row.location_area ?? undefined,
    },
    riskLevel: row.risk_level,
    tags: row.tags ?? [],
    aiInsight: row.ai_insight,
    relatedDiscussionIds: row.related_discussion_ids ?? [],
    createdBy: row.created_by,
    createdAt: row.created_at,
    fieldNoteCount,
    canEdit: false,
    canDelete: false,
  };
}

export function toSiteJournalProject(input: {
  journal: SiteJournalRow;
  entries: SiteJournalEntryRow[];
  noteCounts: Record<string, number>;
  people: Record<string, JournalPerson>;
  viewerId?: string | null;
  similarSlugs?: string[];
  /**
   * Rows of site_journal_contributors the viewer may read. When omitted (list
   * views, link-only readers) the owner and entry authors are shown instead.
   */
  contributorRows?: JournalContributorRow[];
}): SiteJournalProject {
  const { journal, entries, noteCounts, people, viewerId, similarSlugs = [], contributorRows } = input;
  const isOwner = Boolean(viewerId && viewerId === journal.owner_id);
  const timelineEntries = [...entries]
    .sort((a, b) => b.week_number - a.week_number || b.created_at.localeCompare(a.created_at))
    .map((row) => ({
      ...toTimelineEntry(row, noteCounts[row.id] ?? 0),
      ...entryPermissions({ viewerId, authorId: row.created_by, ownerId: journal.owner_id, status: journal.status }),
    }));
  const latestWeek = timelineEntries[0]?.weekNumber ?? 1;
  const health = mapHealthToUi(journal.health_status);
  const owner = people[journal.owner_id];
  const procurement = timelineEntries.find((entry) => /procurement|vendor|material/i.test(entry.entryType));
  const execution = timelineEntries.find((entry) => /execution|milestone|labor/i.test(entry.entryType));
  const highRisk = timelineEntries.find((entry) => entry.riskLevel === "high");
  const firstImage = timelineEntries.flatMap((entry) => entry.media).find((media) => media.type === "image");
  const rows = contributorRows ?? [];
  const accepted = contributorRows
    ? [journal.owner_id, ...rows.filter((row) => row.status === "accepted").map((row) => row.profile_id)]
    : [journal.owner_id, ...entries.map((row) => row.created_by)];
  const contributorIds = [...new Set(accepted)];
  const roleOf = (id: string) => rows.find((row) => row.profile_id === id)?.role ?? null;
  const viewerRole = journalViewerRole({ viewerId, ownerId: journal.owner_id, contributors: rows });
  const canAddEntries =
    canAddEntry(journal.status) &&
    (isOwner || viewerRole === "contributor" || (!contributorRows && Boolean(viewerId && contributorIds.includes(viewerId))));
  return {
    id: journal.id,
    slug: journal.slug,
    title: journal.title,
    city: journal.city ?? "",
    region: journal.region ?? "",
    marketType: journal.project_type ?? "Construction",
    projectType: journal.project_type ?? "",
    budgetRange: journal.budget_range ?? "",
    timeline: {
      started: journal.timeline_start_date,
      week: latestWeek,
      progressPercent: progressPercent(latestWeek),
      stage: timelineStage(latestWeek, health),
    },
    leadContributor: {
      name: owner?.name ?? "Journal owner",
      identityKey: journal.owner_id,
      badge: owner?.badge ?? "Owner",
    },
    contributors: contributorIds.map((id) => ({
      name: people[id]?.name ?? (id === journal.owner_id ? "Journal owner" : "Contributor"),
      badge: id === journal.owner_id ? "Owner" : "Contributor",
      identityKey: id,
      role: id === journal.owner_id ? null : roleOf(id),
      href: people[id]?.href ?? null,
    })),
    invitations: isOwner
      ? rows
          .filter((row) => row.status === "invited")
          .map((row) => ({
            name: people[row.profile_id]?.name ?? "Member",
            identityKey: row.profile_id,
            role: row.role,
            invitedAt: row.created_at,
            href: people[row.profile_id]?.href ?? null,
          }))
      : [],
    viewerRole,
    health,
    status: journal.status,
    visibility: journal.visibility,
    featured: journal.featured,
    ownerId: journal.owner_id,
    // Factual: the latest entry its author marked high risk. No generated wording.
    aiRiskPulse: highRisk ? `Week ${highRisk.weekNumber}: ${highRisk.title}` : "No weekly entry is marked high risk.",
    aiSummary: journal.ai_summary || "",
    description: journal.description ?? "",
    procurementSignal: procurement?.title || "No procurement update yet.",
    executionStatus: execution?.title || timelineEntries[0]?.title || "No weekly entry yet.",
    weatherRisk: timelineEntries.some((entry) => entry.tags.some((tag) => /weather|rain|monsoon/i.test(tag)))
      ? "Weather tagged on a recent entry."
      : "No weather tag on recent entries.",
    activeDiscussionCount: Object.values(noteCounts).reduce((sum, count) => sum + count, 0),
    updatePreview: timelineEntries[0]?.content.slice(0, 180) || journal.description?.slice(0, 180) || "",
    mediaCover: journal.cover_media || firstImage?.url || "",
    coverMedia: journal.cover_media ?? "",
    tags: journal.tags ?? [],
    relatedExperts: [],
    similarProjects: similarSlugs,
    recommendations: similarSlugs.slice(0, 3).map((slug) => `/journals/${encodeURIComponent(slug)}`),
    timelineEntries,
    canEdit: canAddEntries,
    canEditDetails: isOwner && canEditJournalDetails(journal.status),
    canDelete: isOwner && canDeleteJournal(journal.status),
    canManageContributors: isOwner && journal.status !== "archived",
  };
}

export function canSubmitJournal(status: JournalStatus) {
  return status === "draft";
}

export function canAddEntry(status: JournalStatus) {
  return status === "draft" || status === "pending_review" || status === "published";
}

export function generateSiteJournalAiSummary(journal: SiteJournalRow, entries: SiteJournalEntryRow[]) {
  const latest = [...entries].sort(
    (a, b) => b.week_number - a.week_number || b.created_at.localeCompare(a.created_at),
  )[0];
  const facts = [journal.project_type, journal.city, journal.region, journal.budget_range].filter(Boolean).join(" · ");
  const latestUpdate = latest
    ? `Latest field update (week ${latest.week_number}): ${latest.title}. ${latest.content.slice(0, 260)}`
    : "No weekly field entry has been added yet.";
  const journalFacts = facts ? ` — ${facts}` : "";
  return [
    "AI-assisted, evidence-only summary.",
    `${journal.title}${journalFacts}.`,
    latestUpdate,
    `Current health: ${mapHealthToUi(journal.health_status)}.`,
  ].join(" ");
}

export function generateSiteJournalAiInsight(entry: SiteJournalEntryRow) {
  let risk = "low";
  if (entry.risk_level === "medium") risk = "medium";
  if (entry.risk_level === "high") risk = "high";
  return `AI-assisted, evidence-only insight: ${risk} risk recorded in the ${entry.entry_type.toLowerCase()} update.`;
}
