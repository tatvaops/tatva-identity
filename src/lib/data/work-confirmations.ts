import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { getOrganisationsByIds, getProfilesByIds, viewerBlockedIds } from "@/lib/data/network";
import { isUuidSyntax } from "@/lib/data/query";
import { isDemoRecordId } from "@/lib/domain/demo";
import { brandPublicHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { isNamedProfile } from "@/lib/domain/unnamed-profile";
import {
  confirmationState,
  dayMonthYear,
  experienceLabel,
  firstName,
  groupByItem,
  isConfirmationToken,
  isRelationship,
  markReciprocal,
  monthYear,
  parseSnapshot,
  photoLabel,
  WORK_CONFIRMATIONS_KEY,
  type ConfirmationBasis,
  type ConfirmationItem,
  type ConfirmationItemKind,
  type ConfirmationOrganisation,
  type ConfirmationPerson,
  type ConfirmationStatus,
  type GivenConfirmation,
  type OwnConfirmation,
  type OwnConfirmations,
  type PublicConfirmation,
  type PublicConfirmationMap,
  type Relationship,
} from "@/lib/domain/work-confirmation";
import { isFeatureEnabled } from "@/lib/features/flags";
import { createAnonSupabase } from "@/lib/supabase/anon";
import { createServerSupabase } from "@/lib/supabase/server";
import type { PublicProfile } from "@/lib/types/identity";

/**
 * Work confirmations by link: reads for /passport, /confirm/[token] and the
 * public passports. Everything here goes through the caller's own Supabase
 * client, so row level security decides what each viewer may read.
 *
 * Nothing shows until the operator switch is on AND the table exists
 * (supabase/migrations/20261222200000_work_confirmations.sql). Until then the
 * loaders return their empty answers and every page looks as it did before.
 */

export const WORK_CONFIRMATIONS_TAG = "work-confirmations-installed";

/** 32 random bytes as base64url: the secret in the link. Shown once, never stored. */
export function newConfirmationToken(): string {
  return randomBytes(32).toString("base64url");
}

/** What the database keeps instead of the token. */
export function hashConfirmationToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function isTableMissing(error: { code?: string | null } | null | undefined) {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

/**
 * Is the table there? Cached for five minutes. A missing table is a stable
 * answer and is cached; any other failure throws, so it is never stored.
 */
const probeInstalled = unstable_cache(
  async (): Promise<boolean> => {
    const supabase = createAnonSupabase();
    if (!supabase) return false;
    const { error } = await supabase.from("work_confirmations").select("id").limit(0);
    if (!error) return true;
    if (isTableMissing(error)) return false;
    throw new Error(`work_confirmations probe failed: ${error.message}`);
  },
  ["work-confirmations-installed"],
  { revalidate: 300, tags: [WORK_CONFIRMATIONS_TAG] },
);

/** The switch is on and the migration is applied. Fails closed. */
export const workConfirmationsLive = cache(async function workConfirmationsLive(): Promise<boolean> {
  if (!(await isFeatureEnabled(WORK_CONFIRMATIONS_KEY))) return false;
  try {
    return await probeInstalled();
  } catch {
    return false;
  }
});

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------
function personFrom(profile: PublicProfile): ConfirmationPerson {
  return {
    id: profile.id,
    name: profile.fullName.trim(),
    handle: profile.handle,
    href: personPublicHref(profile.handle, profile.occupationMode),
    avatarPath: profile.avatarPath,
    headline: profile.headline,
    identityChecked: profile.identityVerified,
  };
}

/**
 * Listed, named people only. On public pages anyone the viewer has blocked is
 * left out too; the two people's own lists keep them, so a confirmation can
 * still be removed.
 */
async function peopleById(ids: string[], options: { dropBlocked: boolean }): Promise<Map<string, ConfirmationPerson>> {
  const unique = [...new Set(ids.filter(isUuidSyntax))];
  if (unique.length === 0) return new Map();
  const [profiles, blocked] = await Promise.all([
    getProfilesByIds(unique),
    options.dropBlocked ? viewerBlockedIds() : Promise.resolve([] as string[]),
  ]);
  const blockedSet = new Set(blocked);
  const people = new Map<string, ConfirmationPerson>();
  for (const profile of profiles) {
    if (blockedSet.has(profile.id) || !isNamedProfile(profile.fullName)) continue;
    people.set(profile.id, personFrom(profile));
  }
  return people;
}

type OrganisationLink = { name: string; href: string };

/** Organisations the viewer may see; hidden and demonstration organisations are left out. */
async function organisationsById(ids: Array<string | null | undefined>): Promise<Map<string, OrganisationLink>> {
  const unique = [...new Set(ids.filter((id): id is string => isUuidSyntax(id) && !isDemoRecordId(id)))];
  if (unique.length === 0) return new Map();
  const rows = await getOrganisationsByIds(unique);
  return new Map(rows.map((org) => [org.id, { name: org.name, href: brandPublicHref(org.passportKind, org.slug) }]));
}

async function projectsById(ids: Array<string | null | undefined>): Promise<Map<string, OrganisationLink>> {
  const unique = [...new Set(ids.filter((id): id is string => isUuidSyntax(id) && !isDemoRecordId(id)))];
  if (unique.length === 0) return new Map();
  const supabase = await createServerSupabase();
  if (!supabase) return new Map();
  const { data, error } = await supabase.from("network_projects").select("id, slug, name").in("id", unique);
  if (error || !data) return new Map();
  return new Map(
    (data as Array<{ id: string; slug: string; name: string }>).map((row) => [row.id, { name: row.name, href: `/projects/${row.slug}` }]),
  );
}

function organisationFor(
  row: { confirmer_organisation_id: string | null; confirmer_organisation_text: string | null },
  organisations: Map<string, OrganisationLink>,
): ConfirmationOrganisation | null {
  if (row.confirmer_organisation_id) {
    const org = organisations.get(row.confirmer_organisation_id);
    return org ? { name: org.name, href: org.href } : null;
  }
  const typed = row.confirmer_organisation_text?.trim();
  return typed ? { name: typed, href: null } : null;
}

function itemOf(row: { experience_id: string | null; portfolio_item_id: string | null }): { kind: ConfirmationItemKind; id: string } | null {
  if (row.experience_id) return { kind: "experience", id: row.experience_id };
  if (row.portfolio_item_id) return { kind: "photo", id: row.portfolio_item_id };
  return null;
}

function statusOf(value: unknown): ConfirmationStatus {
  return value === "confirmed" || value === "declined" || value === "lapsed" ? value : "pending";
}

// ---------------------------------------------------------------------------
// /confirm/[token]
// ---------------------------------------------------------------------------
export type ConfirmRequester = {
  id: string;
  name: string;
  firstName: string;
  handle: string;
  href: string;
  avatarPath: string | null;
  headline: string | null;
};

export type ConfirmLinkState = "open" | "yours" | "answered_by_you" | "answered" | "expired" | "lapsed" | "blocked";

export type OpenedConfirmation =
  | { state: "not_found" }
  | { state: "unavailable" }
  | { state: "error" }
  | {
      state: ConfirmLinkState;
      kind: ConfirmationItemKind;
      signedIn: boolean;
      requester: ConfirmRequester;
      /** "22 Dec 2026" */
      createdDay: string;
      expiresDay: string;
      /** Only for a signed-in person other than the asker while the link is open, the asker, and the person who answered. */
      item: ConfirmationItem | null;
      /** The asker's view of the link. */
      linkStatus: "pending" | "expired" | "confirmed" | "declined" | "lapsed" | null;
      answer: {
        status: "confirmed" | "declined";
        relationship: Relationship | null;
        role: string | null;
        organisationText: string | null;
        note: string | null;
        answeredDay: string;
      } | null;
    };

type OpenPayload = {
  state?: string;
  kind?: string;
  signed_in?: boolean;
  created_at?: string;
  expires_at?: string;
  requester?: {
    id?: string;
    handle?: string;
    full_name?: string;
    headline?: string | null;
    avatar_path?: string | null;
    occupation_mode?: string | null;
  };
  item?: unknown;
  link_status?: string;
  answer?: {
    status?: string;
    relationship?: string | null;
    role?: string | null;
    organisation_id?: string | null;
    organisation_text?: string | null;
    note?: string | null;
    answered_at?: string | null;
  };
};

const LINK_STATES: readonly ConfirmLinkState[] = ["open", "yours", "answered_by_you", "answered", "expired", "lapsed", "blocked"];

/** Opens a link for the current viewer. Never throws; a failed read is state "error". */
export async function openConfirmation(token: string): Promise<OpenedConfirmation> {
  if (!isConfirmationToken(token)) return { state: "not_found" };
  const supabase = await createServerSupabase();
  if (!supabase) return { state: "error" };
  const { data, error } = await supabase.rpc("work_confirmation_open", { p_token_hash: hashConfirmationToken(token) });
  if (error || !data || typeof data !== "object") return { state: "error" };
  const payload = data as OpenPayload;
  if (payload.state === "not_found" || payload.state === "unavailable") return { state: payload.state };
  const state = LINK_STATES.find((value) => value === payload.state);
  const kind: ConfirmationItemKind | null = payload.kind === "experience" || payload.kind === "photo" ? payload.kind : null;
  const requester = payload.requester;
  if (!state || !kind || !requester?.id || !requester.handle || !requester.full_name) return { state: "error" };

  const answer = payload.answer;
  const answerStatus = answer?.status === "confirmed" || answer?.status === "declined" ? answer.status : null;
  const linkStatus = payload.link_status;
  return {
    state,
    kind,
    signedIn: payload.signed_in === true,
    requester: {
      id: requester.id,
      name: requester.full_name.trim(),
      firstName: firstName(requester.full_name),
      handle: requester.handle,
      href: personPublicHref(requester.handle, requester.occupation_mode),
      avatarPath: requester.avatar_path ?? null,
      headline: requester.headline ?? null,
    },
    createdDay: dayMonthYear(payload.created_at),
    expiresDay: dayMonthYear(payload.expires_at),
    item: payload.item === undefined ? null : parseSnapshot(kind, payload.item),
    linkStatus:
      linkStatus === "pending" || linkStatus === "expired" || linkStatus === "confirmed" || linkStatus === "declined" || linkStatus === "lapsed"
        ? linkStatus
        : null,
    answer:
      answer && answerStatus
        ? {
            status: answerStatus,
            relationship: isRelationship(answer.relationship) ? answer.relationship : null,
            role: answer.role ?? null,
            organisationText: answer.organisation_text ?? null,
            note: answer.note ?? null,
            answeredDay: dayMonthYear(answer.answered_at),
          }
        : null,
  };
}

/** Organisations the person may name in an answer: ones they created or belong to. Demonstration ones are left out. */
export async function listConfirmerOrganisations(profileId: string): Promise<Array<{ id: string; name: string }>> {
  if (!isUuidSyntax(profileId)) return [];
  const supabase = await createServerSupabase();
  if (!supabase) return [];
  const [owned, member] = await Promise.all([
    supabase.from("organisations").select("id, name").eq("created_by", profileId).limit(50),
    supabase.from("organisation_members").select("organisations(id, name)").eq("profile_id", profileId).eq("invite_status", "active").limit(50),
  ]);
  const byId = new Map<string, string>();
  for (const row of (owned.data ?? []) as Array<{ id: string; name: string }>) byId.set(row.id, row.name);
  for (const row of (member.data ?? []) as Array<{ organisations: unknown }>) {
    const org = row.organisations as { id?: string; name?: string } | null;
    if (org?.id && org.name) byId.set(org.id, org.name);
  }
  return [...byId.entries()]
    .filter(([id]) => !isDemoRecordId(id))
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------------------
// /passport: the asker's own links, and answers they gave
// ---------------------------------------------------------------------------
const OWN_COLUMNS =
  "id, experience_id, portfolio_item_id, status, expires_at, confirmer_id, relationship, confirmer_role, confirmer_organisation_id, confirmer_organisation_text, note, shown, created_at, answered_at, sent_to_label";

type OwnRow = {
  id: string;
  experience_id: string | null;
  portfolio_item_id: string | null;
  status: string;
  expires_at: string;
  confirmer_id: string | null;
  relationship: string | null;
  confirmer_role: string | null;
  confirmer_organisation_id: string | null;
  confirmer_organisation_text: string | null;
  note: string | null;
  shown: boolean;
  created_at: string;
  answered_at: string | null;
  sent_to_label: string | null;
};

/** Null when confirmations are off, not installed, or could not be read: the owner UI then stays hidden. */
export async function listOwnConfirmations(profileId: string): Promise<OwnConfirmations | null> {
  if (!isUuidSyntax(profileId) || !(await workConfirmationsLive())) return null;
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("work_confirmations")
    .select(OWN_COLUMNS)
    .eq("requester_id", profileId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error || !data) return null;
  const rows = data as OwnRow[];
  const [people, organisations] = await Promise.all([
    peopleById(
      rows.map((row) => row.confirmer_id ?? ""),
      { dropBlocked: false },
    ),
    organisationsById(rows.map((row) => row.confirmer_organisation_id)),
  ]);
  const now = new Date();
  const byItem: Record<string, OwnConfirmation[]> = {};
  for (const row of rows) {
    const item = itemOf(row);
    if (!item) continue;
    const status = statusOf(row.status);
    const list = byItem[item.id] ?? [];
    byItem[item.id] = list;
    list.push({
      id: row.id,
      itemKind: item.kind,
      itemId: item.id,
      status,
      state: confirmationState({ status, expiresAt: row.expires_at, shown: row.shown, confirmerId: row.confirmer_id }, now),
      sentToLabel: row.sent_to_label,
      createdAt: row.created_at,
      answeredDay: row.answered_at ? dayMonthYear(row.answered_at) : null,
      confirmer: row.confirmer_id ? (people.get(row.confirmer_id) ?? null) : null,
      relationship: isRelationship(row.relationship) ? row.relationship : null,
      role: row.confirmer_role,
      organisation: organisationFor(row, organisations),
      note: row.note,
    });
  }
  return { byItem };
}

type GivenRow = {
  id: string;
  requester_id: string;
  experience_id: string | null;
  portfolio_item_id: string | null;
  status: string;
  shown: boolean;
  answered_at: string | null;
};

/** Answers this member gave, newest first. Empty when off, not installed or unreadable. */
export async function listGivenConfirmations(profileId: string): Promise<GivenConfirmation[]> {
  if (!isUuidSyntax(profileId) || !(await workConfirmationsLive())) return [];
  const supabase = await createServerSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("work_confirmations")
    .select("id, requester_id, experience_id, portfolio_item_id, status, shown, answered_at")
    .eq("confirmer_id", profileId)
    .order("answered_at", { ascending: false })
    .limit(100);
  if (error || !data) return [];
  const rows = data as GivenRow[];
  const experienceIds = rows.map((row) => row.experience_id).filter((id): id is string => Boolean(id));
  const photoIds = rows.map((row) => row.portfolio_item_id).filter((id): id is string => Boolean(id));
  const [people, experiences, photos] = await Promise.all([
    peopleById(
      rows.map((row) => row.requester_id),
      { dropBlocked: false },
    ),
    experienceIds.length
      ? supabase.from("professional_experiences").select("id, title, organisation_name_text").in("id", experienceIds)
      : Promise.resolve({ data: [] as unknown[], error: null }),
    photoIds.length
      ? supabase.from("work_portfolio_items").select("id, caption, work_category").in("id", photoIds)
      : Promise.resolve({ data: [] as unknown[], error: null }),
  ]);
  const labels = new Map<string, string>();
  for (const row of (experiences.data ?? []) as Array<{ id: string; title: string; organisation_name_text: string | null }>) {
    labels.set(row.id, experienceLabel({ title: row.title, organisationName: row.organisation_name_text }));
  }
  for (const row of (photos.data ?? []) as Array<{ id: string; caption: string | null; work_category: string | null }>) {
    labels.set(row.id, photoLabel({ caption: row.caption, workCategory: row.work_category }));
  }
  const given: GivenConfirmation[] = [];
  for (const row of rows) {
    const item = itemOf(row);
    if (!item) continue;
    given.push({
      id: row.id,
      status: statusOf(row.status),
      itemKind: item.kind,
      itemLabel: labels.get(item.id) ?? null,
      requester: people.get(row.requester_id) ?? null,
      answeredDay: row.answered_at ? dayMonthYear(row.answered_at) : null,
      shown: row.shown,
    });
  }
  return given;
}

// ---------------------------------------------------------------------------
// Public passports
// ---------------------------------------------------------------------------
export type ProfileConfirmations = { roles: PublicConfirmationMap; photos: PublicConfirmationMap };

export const NO_CONFIRMATIONS: ProfileConfirmations = Object.freeze({ roles: {}, photos: {} }) as ProfileConfirmations;

type PublicRow = {
  id: string;
  experience_id: string | null;
  portfolio_item_id: string | null;
  confirmer_id: string;
  relationship: string | null;
  confirmer_role: string | null;
  confirmer_organisation_id: string | null;
  confirmer_organisation_text: string | null;
  note: string | null;
  shared_organisation_id: string | null;
  shared_project_id: string | null;
  answered_at: string | null;
};

type PublicLookups = {
  people: Map<string, ConfirmationPerson>;
  organisations: Map<string, OrganisationLink>;
  projects: Map<string, OrganisationLink>;
  requesterFirstName: string;
};

/** A shared organisation first, then a shared project; only ones the viewer may see. */
function basisFor(row: PublicRow, lookups: PublicLookups): ConfirmationBasis | null {
  const organisation = row.shared_organisation_id ? lookups.organisations.get(row.shared_organisation_id) : undefined;
  if (organisation) return { kind: "organisation", name: organisation.name, href: organisation.href };
  const project = row.shared_project_id ? lookups.projects.get(row.shared_project_id) : undefined;
  if (project) return { kind: "project", name: project.name, href: project.href };
  return null;
}

/** Null when the row cannot be shown honestly (unlisted confirmer, missing answer fields). */
function publicConfirmationFrom(row: PublicRow, kind: ConfirmationItemKind, lookups: PublicLookups): PublicConfirmation | null {
  const confirmer = lookups.people.get(row.confirmer_id);
  const { relationship, confirmer_role: role, answered_at: answeredAt } = row;
  if (!confirmer || !isRelationship(relationship) || !role || !answeredAt) return null;
  return {
    id: row.id,
    itemKind: kind,
    confirmer,
    relationship,
    role,
    organisation: organisationFor(row, lookups.organisations),
    note: row.note?.trim() || null,
    answeredAt,
    answeredMonth: monthYear(answeredAt),
    answeredDay: dayMonthYear(answeredAt),
    basis: basisFor(row, lookups),
    reciprocal: false,
    requesterFirstName: lookups.requesterFirstName,
  };
}

/**
 * Confirmations shown on one person's public pages, keyed by role and photo id.
 * Row level security already limits them to listed people, visible items and
 * no blocks; this also leaves out unnamed people and anyone the viewer blocked.
 */
export async function listPublicConfirmations(profile: Pick<PublicProfile, "id" | "fullName">): Promise<ProfileConfirmations> {
  if (!isUuidSyntax(profile.id) || !(await workConfirmationsLive())) return NO_CONFIRMATIONS;
  const supabase = await createServerSupabase();
  if (!supabase) return NO_CONFIRMATIONS;
  const { data, error } = await supabase
    .from("work_confirmations")
    .select(
      "id, experience_id, portfolio_item_id, confirmer_id, relationship, confirmer_role, confirmer_organisation_id, confirmer_organisation_text, note, shared_organisation_id, shared_project_id, answered_at",
    )
    .eq("requester_id", profile.id)
    .eq("status", "confirmed")
    .eq("shown", true)
    .order("answered_at", { ascending: false })
    .limit(200);
  if (error || !data || data.length === 0) return NO_CONFIRMATIONS;
  const rows = data as PublicRow[];
  const confirmerIds = [...new Set(rows.map((row) => row.confirmer_id))];
  const [people, organisations, projects, mutual] = await Promise.all([
    peopleById(confirmerIds, { dropBlocked: true }),
    organisationsById(rows.flatMap((row) => [row.confirmer_organisation_id, row.shared_organisation_id])),
    projectsById(rows.map((row) => row.shared_project_id)),
    supabase
      .from("work_confirmations")
      .select("requester_id")
      .eq("confirmer_id", profile.id)
      .eq("status", "confirmed")
      .eq("shown", true)
      .in("requester_id", confirmerIds),
  ]);
  const confirmedByAsker = new Set(
    mutual.error ? [] : ((mutual.data ?? []) as Array<{ requester_id: string }>).map((row) => row.requester_id),
  );
  const lookups: PublicLookups = { people, organisations, projects, requesterFirstName: firstName(profile.fullName) };

  const roles: Array<{ itemId: string; row: PublicConfirmation }> = [];
  const photos: Array<{ itemId: string; row: PublicConfirmation }> = [];
  for (const row of rows) {
    const item = itemOf(row);
    const confirmation = item ? publicConfirmationFrom(row, item.kind, lookups) : null;
    if (!item || !confirmation) continue;
    const target = item.kind === "experience" ? roles : photos;
    target.push({ itemId: item.id, row: confirmation });
  }
  const mark = (map: PublicConfirmationMap): PublicConfirmationMap =>
    Object.fromEntries(Object.entries(map).map(([key, list]) => [key, markReciprocal(list, confirmedByAsker)]));
  return { roles: mark(groupByItem(roles)), photos: mark(groupByItem(photos)) };
}
