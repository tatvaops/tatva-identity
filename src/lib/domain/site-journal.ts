import { z } from "zod";
import { formatCount, formatCountLine } from "@/lib/domain/count-line";
import { isDemoRecordId } from "@/lib/domain/demo";
import { humanizeKey } from "@/lib/domain/humanize";
import { openingFactValue } from "@/lib/domain/opening-facts";
import { postedAgo } from "@/lib/domain/posted-ago";
import { NEW_SITE_JOURNAL_PATH } from "@/lib/domain/site-journal-routes";
import { isOwnObjectPath } from "@/lib/media/upload-rules";

export const JOURNAL_STATUSES = ["draft", "pending_review", "published", "archived"] as const;
export type JournalStatus = (typeof JOURNAL_STATUSES)[number];

const JOURNAL_STATUS_LABELS: Readonly<Record<JournalStatus, string>> = {
  draft: "Draft",
  pending_review: "Pending review",
  published: "Published",
  archived: "Archived",
};

/** A journal's status as words ("Pending review"). A status this list does not know is humanised, never shown as a key. */
export function journalStatusLabel(status: string | null | undefined): string {
  if (typeof status !== "string") return "";
  return (JOURNAL_STATUSES as readonly string[]).includes(status) ? JOURNAL_STATUS_LABELS[status as JournalStatus] : humanizeKey(status);
}

export const JOURNAL_HEALTH = ["stable", "watch_procurement", "delay_risk", "stabilized"] as const;
export type JournalHealth = (typeof JOURNAL_HEALTH)[number];

/** The stored health as words, the public chip's wording for the three it shows ("Procurement watch", "Delay risk"). */
const JOURNAL_HEALTH_LABELS: Readonly<Record<JournalHealth, string>> = {
  stable: "Stable",
  watch_procurement: "Procurement watch",
  delay_risk: "Delay risk",
  stabilized: "Stabilised",
};

/** A journal's health as words. A value this list does not know is humanised, never shown as a key. */
export function journalHealthLabel(health: string | null | undefined): string {
  if (typeof health !== "string") return "";
  return (JOURNAL_HEALTH as readonly string[]).includes(health) ? JOURNAL_HEALTH_LABELS[health as JournalHealth] : humanizeKey(health);
}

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

/** Entry types as printed. The stored values never change: the database and its filters rely on them. */
const ENTRY_TYPE_LABEL_LIST: ReadonlyArray<readonly [JournalEntryType, string]> = [
  ["Execution Update", "Execution update"],
  ["Procurement Insight", "Procurement insight"],
  ["Labor Update", "Labour update"],
  ["Vendor Change", "Vendor change"],
  ["Risk Alert", "Risk alert"],
  ["Milestone", "Milestone"],
  ["Cost Change", "Cost change"],
  ["Material Delivery", "Material delivery"],
  ["AI Observation", "AI observation"],
  ["Field Note", "Field note"],
];

/** Lookup key that ignores case and separators: "Labor Update", "labor_update" and "laborUpdate" are one type. */
function entryTypeKey(type: string) {
  return humanizeKey(type).toLowerCase();
}

const ENTRY_TYPE_LABELS: ReadonlyMap<string, string> = new Map(
  ENTRY_TYPE_LABEL_LIST.map(([type, label]) => [entryTypeKey(type), label] as const),
);

/** Printed when an entry has no type at all. */
const UNTYPED_ENTRY_LABEL = "Weekly entry";

/**
 * The entry type as words. Known types keep their house spelling ("Labour update"),
 * whatever case or separators they were stored with; anything else (older seeds
 * store "procurement_update") is humanised, so a raw key never reaches the screen.
 */
export function entryTypeLabel(type: string | null | undefined): string {
  if (typeof type !== "string" || !type.trim()) return UNTYPED_ENTRY_LABEL;
  return ENTRY_TYPE_LABELS.get(entryTypeKey(type)) ?? (humanizeKey(type) || UNTYPED_ENTRY_LABEL);
}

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

export type JournalPerson = { name: string; badge?: string | null; href?: string | null; avatarPath?: string | null };

export type JournalViewerRole = "owner" | "contributor" | "invited" | "none";

export type JournalContributorView = {
  name: string;
  badge: string;
  identityKey: string;
  role: string | null;
  href: string | null;
  avatarPath: string | null;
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
  /** The journal row's own last change (its creation when never edited). Entries do not move it. */
  updatedAt: string;
  leadContributor: {
    name: string;
    identityKey: string;
    badge: string;
    /** The owner's public photo, when their profile is public. */
    avatarPath?: string | null;
    /** The owner's public profile, when it is public. */
    href?: string | null;
  };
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
  /** Related public journals with a printable name (their title, else words made from the slug). */
  relatedJournals: RelatedJournal[];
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
  /** The author's public photo. Never set on a removed note. */
  avatar_path: string | null;
  created_at: string;
  deleted: boolean;
  replies: FieldNoteView[];
};

export type FieldNoteRow = {
  id: string;
  entry_id: string;
  parent_id: string | null;
  author_id: string;
  content: string;
  deleted_at: string | null;
  created_at: string;
};

/** One note as shown. A removed note keeps its place in the thread and says nothing about who wrote it. */
function fieldNoteView(row: FieldNoteRow, people: Record<string, JournalPerson>): FieldNoteView {
  const removed = Boolean(row.deleted_at);
  const author = removed ? undefined : people[row.author_id];
  return {
    id: row.id,
    author_name: removed ? "Removed" : (author?.name ?? "Member"),
    content: removed ? "This field note was removed." : row.content,
    identity_key: removed ? row.id : row.author_id,
    avatar_path: author?.avatarPath ?? null,
    created_at: row.created_at,
    deleted: removed,
    replies: [],
  };
}

/** Notes with their replies nested under them, in the order they were read. */
export function fieldNoteThreads(rows: FieldNoteRow[], people: Record<string, JournalPerson>): FieldNoteView[] {
  return rows
    .filter((row) => !row.parent_id)
    .map((row) => ({
      ...fieldNoteView(row, people),
      replies: rows.filter((child) => child.parent_id === row.id).map((child) => fieldNoteView(child, people)),
    }));
}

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
  /** Related journals with their titles. Preferred over `similarSlugs`, which carry no name. */
  similar?: ReadonlyArray<{ slug: string; title?: string | null }>;
  /**
   * Rows of site_journal_contributors the viewer may read. When omitted (list
   * views, link-only readers) the owner and entry authors are shown instead.
   */
  contributorRows?: JournalContributorRow[];
}): SiteJournalProject {
  const { journal, entries, noteCounts, people, viewerId, contributorRows } = input;
  const similarSlugs = input.similar ? input.similar.map((row) => row.slug) : (input.similarSlugs ?? []);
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
    updatedAt: journal.updated_at || journal.created_at,
    leadContributor: {
      name: owner?.name ?? "Journal owner",
      identityKey: journal.owner_id,
      badge: owner?.badge ?? "Owner",
      avatarPath: owner?.avatarPath ?? null,
      href: owner?.href ?? null,
    },
    contributors: contributorIds.map((id) => ({
      name: people[id]?.name ?? (id === journal.owner_id ? "Journal owner" : "Contributor"),
      badge: id === journal.owner_id ? "Owner" : "Contributor",
      identityKey: id,
      role: id === journal.owner_id ? null : roleOf(id),
      href: people[id]?.href ?? null,
      avatarPath: people[id]?.avatarPath ?? null,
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
    relatedJournals: relatedJournals(input.similar ?? similarSlugs.map((slug) => ({ slug }))),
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
  const facts = [journal.project_type, journal.city, journal.region, openingFactValue(journal.budget_range)]
    .filter(Boolean)
    .join(" · ");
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
  return `AI-assisted, evidence-only insight: ${risk} risk recorded under “${entryTypeLabel(entry.entry_type)}”.`;
}

/* ------------------------------------------------------------------ */
/* Directory and cards: related journals, dates, week strip, photos,  */
/* activity and live counts. Pure, so cards render the same anywhere. */
/* ------------------------------------------------------------------ */

/** Where "Start a site journal" leads: the form, or sign-in first and then back to the form. */
export function startJournalHref(signedIn: boolean): string {
  return signedIn ? NEW_SITE_JOURNAL_PATH : `/auth/sign-in?next=${encodeURIComponent(NEW_SITE_JOURNAL_PATH)}`;
}

export type RelatedJournal = { slug: string; title: string };

/** Related journals with a printable name: the title, else words made from the slug, never the slug itself. */
function relatedJournals(rows: ReadonlyArray<{ slug: string; title?: string | null }>): RelatedJournal[] {
  const seen = new Set<string>();
  const list: RelatedJournal[] = [];
  for (const row of rows) {
    const slug = typeof row.slug === "string" ? row.slug.trim() : "";
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    const title = row.title?.trim() || humanizeKey(slug);
    if (title) list.push({ slug, title });
  }
  return list;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * "9 Dec 2026" in India time, the same on the server and in the browser. Written
 * out by hand because Intl month names differ between runtimes ("Sept" in one,
 * "Sep" in another), which breaks hydration. Null when the value cannot be read.
 */
export function journalDateLabel(value: string | null | undefined): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return null;
  const local = new Date(time + IST_OFFSET_MS);
  return `${local.getUTCDate()} ${MONTHS[local.getUTCMonth()]} ${local.getUTCFullYear()}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** The highest week number a weekly entry accepts (createSiteJournalEntrySchema). */
const ENTRY_WEEK_MAX = 500;

/**
 * The site week a new entry is most likely about: whole days from the journal's
 * start date to `now`, both in India time, in weeks, plus one, so the start
 * date's own week is week 1. A start date still ahead gives week 1. Null when the
 * date cannot be read or the week passes the highest one an entry accepts.
 */
export function journalWeekAt(started: string | null | undefined, now = Date.now()): number | null {
  if (typeof started !== "string" || !started.trim()) return null;
  const time = new Date(started).getTime();
  if (!Number.isFinite(time) || !Number.isFinite(now)) return null;
  const days = Math.floor((now + IST_OFFSET_MS) / DAY_MS) - Math.floor((time + IST_OFFSET_MS) / DAY_MS);
  const week = Math.floor(days / 7) + 1;
  return week > ENTRY_WEEK_MAX ? null : Math.max(1, week);
}

/**
 * "3 days ago", "just now": lower case, so it reads inside a line ("Updated 3 days
 * ago"). It depends on the clock, so client components call it only after
 * hydration (see JournalTime). Null when the value cannot be read.
 */
export function journalAgo(value: string | null | undefined, now = Date.now()): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const text = postedAgo(value, now);
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : null;
}

/** One week of a journal's strip. `risk` is the highest risk logged that week, null when nothing was logged. */
export type JournalWeekCell = { week: number; entries: number; risk: RiskLevel | null };

export type JournalWeekStrip = {
  /** Consecutive weeks ending at the latest logged week, oldest first. */
  cells: JournalWeekCell[];
  /** The highest week number with an entry: how far the site has come, by its own count. */
  latestWeek: number;
  /** Weeks in `cells` with at least one entry. */
  loggedWeeks: number;
  /** Earlier weeks exist before the first cell. */
  windowed: boolean;
  /** Logged weeks in `cells` whose highest risk is medium. */
  mediumWeeks: number;
  /** Logged weeks in `cells` whose highest risk is high. */
  highWeeks: number;
};

/** Weeks a card's strip shows: a quarter. */
export const JOURNAL_STRIP_WEEKS = 12;

const RISK_RANK: Record<RiskLevel, number> = { low: 1, medium: 2, high: 3 };

function riskOf(value: string): RiskLevel {
  return value === "high" || value === "medium" ? value : "low";
}

/**
 * The weeks a journal has logged, as a strip of up to `maxWeeks` consecutive
 * weeks ending at the latest week with an entry. A week without an entry is an
 * empty cell, so gaps show. Null when no entry has a usable week number.
 */
export function journalWeekStrip(
  entries: ReadonlyArray<Pick<SiteJournalTimelineEntry, "weekNumber" | "riskLevel">>,
  maxWeeks = JOURNAL_STRIP_WEEKS,
): JournalWeekStrip | null {
  const span = Math.max(1, Math.trunc(Number.isFinite(maxWeeks) ? maxWeeks : JOURNAL_STRIP_WEEKS));
  const byWeek = new Map<number, { entries: number; risk: RiskLevel }>();
  for (const entry of entries) {
    const week = entry.weekNumber;
    if (!Number.isInteger(week) || week < 1) continue;
    const risk = riskOf(entry.riskLevel);
    const current = byWeek.get(week);
    if (!current) byWeek.set(week, { entries: 1, risk });
    else byWeek.set(week, { entries: current.entries + 1, risk: RISK_RANK[risk] > RISK_RANK[current.risk] ? risk : current.risk });
  }
  if (byWeek.size === 0) return null;
  const latestWeek = Math.max(...byWeek.keys());
  const firstWeek = Math.max(1, latestWeek - span + 1);
  const cells: JournalWeekCell[] = [];
  for (let week = firstWeek; week <= latestWeek; week += 1) {
    const logged = byWeek.get(week);
    cells.push(logged ? { week, entries: logged.entries, risk: logged.risk } : { week, entries: 0, risk: null });
  }
  return {
    cells,
    latestWeek,
    loggedWeeks: cells.filter((cell) => cell.entries > 0).length,
    windowed: firstWeek > 1,
    mediumWeeks: cells.filter((cell) => cell.risk === "medium").length,
    highWeeks: cells.filter((cell) => cell.risk === "high").length,
  };
}

/**
 * How steadily the strip's weeks were logged: "9 of 12 weeks logged", "Every week
 * logged", "7 of the last 12 weeks logged". Null for a single week, which the
 * week label already says.
 */
export function journalWeekStripCaption(strip: JournalWeekStrip): string | null {
  const total = strip.cells.length;
  if (total <= 1) return null;
  if (strip.windowed) {
    return strip.loggedWeeks === total
      ? `Each of the last ${total} weeks logged`
      : `${strip.loggedWeeks} of the last ${total} weeks logged`;
  }
  return strip.loggedWeeks === total ? "Every week logged" : `${strip.loggedWeeks} of ${total} weeks logged`;
}

function weekCount(count: number, label: string) {
  return `${count} ${label} ${count === 1 ? "week" : "weeks"}`;
}

/** The strip in words, for screen readers: "Week 12. 9 of 12 weeks logged. 1 high-risk week, 2 medium-risk weeks." */
export function journalWeekStripSummary(strip: JournalWeekStrip): string {
  const caption = journalWeekStripCaption(strip);
  const risks = [
    strip.highWeeks > 0 ? weekCount(strip.highWeeks, "high-risk") : null,
    strip.mediumWeeks > 0 ? weekCount(strip.mediumWeeks, "medium-risk") : null,
  ].filter((part): part is string => Boolean(part));
  return [`Week ${strip.latestWeek}.`, caption ? `${caption}.` : null, risks.length > 0 ? `${risks.join(", ")}.` : null]
    .filter(Boolean)
    .join(" ");
}

/** A real photo of the site, as stored (resolve with publicMediaUrl before showing it). */
export type JournalPhoto = { url: string; caption: string | null; week: number | null };

/**
 * Photos for a journal card, newest first: images on weekly entries (latest week
 * first), then the journal's own cover. Videos are left out and a file is listed
 * once. Ask for a few more than you show, so a photo that fails to load can be
 * replaced by the next one.
 */
export function journalPhotos(
  journal: Pick<SiteJournalProject, "timelineEntries" | "coverMedia">,
  max = 6,
): JournalPhoto[] {
  const limit = Math.max(0, Math.trunc(Number.isFinite(max) ? max : 0));
  const photos: JournalPhoto[] = [];
  const seen = new Set<string>();
  const add = (url: string | null | undefined, caption: string | null, week: number | null) => {
    const path = typeof url === "string" ? url.trim() : "";
    if (!path || seen.has(path) || photos.length >= limit) return;
    seen.add(path);
    photos.push({ url: path, caption, week });
  };
  for (const entry of journal.timelineEntries) {
    for (const item of entry.media) {
      if (item.type === "image") add(item.url, item.caption?.trim() || null, entry.weekNumber);
    }
  }
  add(journal.coverMedia, null, null);
  return photos;
}

/** Accessible name of a journal photo: its caption, else the week it belongs to. */
export function journalPhotoAlt(photo: JournalPhoto, journalTitle: string): string {
  if (photo.caption) return photo.caption;
  if (photo.week) return `Week ${photo.week} site photo, ${journalTitle}`;
  return `${journalTitle} cover photo`;
}

/**
 * When the journal last changed: its newest weekly entry or its own last edit,
 * whichever is later. Null when neither can be read.
 */
export function journalActivityAt(
  journal: Readonly<{ updatedAt?: string | null; timelineEntries: ReadonlyArray<Pick<SiteJournalTimelineEntry, "createdAt">> }>,
): string | null {
  let latest: string | null = null;
  let latestTime = Number.NEGATIVE_INFINITY;
  for (const value of [journal.updatedAt, ...journal.timelineEntries.map((entry) => entry.createdAt)]) {
    const time = typeof value === "string" ? new Date(value).getTime() : Number.NaN;
    if (Number.isFinite(time) && time > latestTime) {
      latest = value ?? null;
      latestTime = time;
    }
  }
  return latest;
}

/** Journals by last activity, newest first. Ties and unreadable dates keep their order. */
export function orderJournalsByActivity<
  T extends Readonly<{ updatedAt?: string | null; timelineEntries: ReadonlyArray<Pick<SiteJournalTimelineEntry, "createdAt">> }>,
>(journals: readonly T[]): T[] {
  const timeOf = (journal: T) => {
    const at = journalActivityAt(journal);
    return at ? new Date(at).getTime() : Number.NEGATIVE_INFINITY;
  };
  return journals
    .map((journal, index) => ({ journal, index, time: timeOf(journal) }))
    .sort((a, b) => (a.time === b.time ? a.index - b.index : b.time - a.time))
    .map((item) => item.journal);
}

/**
 * Rows the public directory reads at most (listSiteJournals in
 * src/lib/data/site-journals.ts). A list that reaches it may be cut short, so
 * counts taken from it would understate the network and are not shown.
 */
export const JOURNAL_DIRECTORY_LIMIT = 80;

/** Directory statistics: journals, those on procurement watch or at delay risk, and distinct cities. */
export type JournalPulse = { published: number; watch: number; risk: number; cities: number };

/**
 * Statistics over live journals only: demonstration records (curated or bulk)
 * never count as network size.
 */
export function liveJournalPulse(
  journals: ReadonlyArray<Pick<SiteJournalProject, "id" | "health" | "city">>,
): JournalPulse {
  const live = journals.filter((journal) => !isDemoRecordId(journal.id));
  return {
    published: live.length,
    watch: live.filter((journal) => journal.health === "watch").length,
    risk: live.filter((journal) => journal.health === "risk").length,
    cities: new Set(live.map((journal) => journal.city.trim().toLowerCase()).filter(Boolean)).size,
  };
}

/**
 * "3 live journals across 2 cities · 1 on procurement watch · 1 flagged for delay
 * risk". Parts that would read zero are left out, and with no live journal (or an
 * unknown count) there is no line at all.
 */
export function journalPulseLine(pulse: JournalPulse | null | undefined): string | null {
  if (!pulse) return null;
  const total = formatCountLine(pulse.published, "live journal");
  if (!total) return null;
  const places = pulse.cities > 1 ? formatCountLine(pulse.cities, { one: "city", other: "cities" }) : null;
  const parts = [places ? `${total} across ${places}` : total];
  if (pulse.watch > 0) parts.push(`${formatCount(pulse.watch)} on procurement watch`);
  if (pulse.risk > 0) parts.push(`${formatCount(pulse.risk)} flagged for delay risk`);
  return parts.join(" · ");
}
