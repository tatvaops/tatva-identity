import { cache } from "react";
import { headers } from "next/headers";
import { unstable_cache } from "next/cache";
import { ACTION_LIMITS } from "@/lib/actions/action-guards";
import { clientIp, rateLimit } from "@/lib/auth/rate-limit";
import { isUuidSyntax } from "@/lib/data/query";
import { isDemoRecordId } from "@/lib/domain/demo";
import {
  buildCrewRoster,
  crewInviteProgressLabel,
  crewInviteState,
  crewInviteStateLabel,
  isCrewToken,
  type CrewInviteState,
  type CrewMemberRow,
  type CrewRoleRow,
  type CrewRoster,
} from "@/lib/domain/crew-invites";
import { isFeatureEnabled } from "@/lib/features/flags";
import { createAnonSupabase } from "@/lib/supabase/anon";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * Crew invites: reads for /join/[token] and /companies/[slug]/team.
 *
 * Nothing shows until the operator switch is on AND the migration
 * (supabase/migrations/20261222170000_crew_invites.sql) is applied. Until
 * then no loader touches organisation_invites or the crew_* functions, so
 * pages look exactly as they did before, with no error banners.
 *
 * Every member-driven read uses the caller's own client: row level security
 * and the functions' own checks decide what each viewer may see.
 */

export const CREW_FEATURE_KEY = "company-crew-invites";
export const CREW_SCHEMA_TAG = "crew-schema";

function isFunctionMissing(error: { code?: string | null } | null | undefined) {
  return error?.code === "PGRST202" || error?.code === "42883";
}

/**
 * Is the migration applied? Cached for five minutes. A missing function is a
 * stable answer and is cached; any other failure throws, so it is never
 * stored, and counts as "not installed" for that request only.
 */
const probeCrewSchema = unstable_cache(
  async (): Promise<boolean> => {
    const supabase = createAnonSupabase();
    if (!supabase) return false;
    const { error } = await supabase.rpc("crew_invite_preview", { p_token: "" });
    if (!error) return true;
    if (isFunctionMissing(error)) return false;
    throw new Error(`crew schema probe failed: ${error.message}`);
  },
  ["crew-schema-installed"],
  { revalidate: 300, tags: [CREW_SCHEMA_TAG] },
);

/** The migration is applied, whatever the switch says (confirmations can exist). Fails closed. */
export const crewSchemaInstalled = cache(async function crewSchemaInstalled(): Promise<boolean> {
  try {
    return await probeCrewSchema();
  } catch {
    return false;
  }
});

/** The operator switch is on and the migration is applied. Fails closed. */
export const crewInvitesAvailable = cache(async function crewInvitesAvailable(): Promise<boolean> {
  if (!(await isFeatureEnabled(CREW_FEATURE_KEY))) return false;
  return crewSchemaInstalled();
});

/* ------------------------------------------------------------------ join page */

export type CrewPreviewStatus = "ok" | "invalid" | "expired" | "revoked" | "used_up" | "unavailable" | "rate_limited";
export type CrewViewerState = "signed_out" | "can_join" | "member" | "staff" | "pending";

export type CrewInvitePreview = {
  status: CrewPreviewStatus;
  organisation: {
    id: string;
    slug: string;
    name: string;
    logoPath: string | null;
    coverPath: string | null;
    city: string | null;
    type: string | null;
    passportKind: "service_brand" | "product_brand" | "other";
    gstVerified: boolean;
    kycVerified: boolean;
  } | null;
  roleTitle: string | null;
  memberKind: string | null;
  expiresAt: string | null;
  viewerState: CrewViewerState;
};

type PreviewRow = {
  status: string;
  organisation_id: string | null;
  slug: string | null;
  name: string | null;
  logo_path: string | null;
  cover_path: string | null;
  city: string | null;
  organisation_type: string | null;
  passport_kind: string | null;
  gst_verified: boolean | null;
  kyc_verified: boolean | null;
  role_title: string | null;
  member_kind: string | null;
  expires_at: string | null;
  viewer_state: string | null;
};

const PREVIEW_STATUSES = new Set<CrewPreviewStatus>(["ok", "invalid", "expired", "revoked", "used_up", "unavailable"]);
const VIEWER_STATES = new Set<CrewViewerState>(["signed_out", "can_join", "member", "staff", "pending"]);

function bare(status: CrewPreviewStatus): CrewInvitePreview {
  return { status, organisation: null, roleTitle: null, memberKind: null, expiresAt: null, viewerState: "signed_out" };
}

function passportKindOf(value: string | null): "service_brand" | "product_brand" | "other" {
  return value === "service_brand" || value === "product_brand" ? value : "other";
}

/** Plain data from a crew_invite_preview row. Invalid and unavailable links carry nothing about an organisation. */
export function mapCrewPreview(row: PreviewRow | null | undefined): CrewInvitePreview | null {
  if (!row) return null;
  const status = PREVIEW_STATUSES.has(row.status as CrewPreviewStatus) ? (row.status as CrewPreviewStatus) : null;
  if (!status) return null;
  if (status === "invalid" || status === "unavailable") return bare(status);
  if (!row.organisation_id || !row.slug || !row.name) return null;
  return {
    status,
    organisation: {
      id: row.organisation_id,
      slug: row.slug,
      name: row.name,
      logoPath: row.logo_path,
      coverPath: row.cover_path,
      city: row.city,
      type: row.organisation_type,
      passportKind: passportKindOf(row.passport_kind),
      // A demonstration organisation never reaches here (the preview says "unavailable").
      gstVerified: Boolean(row.gst_verified),
      kycVerified: Boolean(row.kyc_verified),
    },
    roleTitle: row.role_title,
    memberKind: row.member_kind,
    expiresAt: row.expires_at,
    viewerState: VIEWER_STATES.has(row.viewer_state as CrewViewerState) ? (row.viewer_state as CrewViewerState) : "signed_out",
  };
}

/**
 * What a join link shows. Opening it never uses it up. A malformed token is
 * refused before any database call; the per-IP limit keeps guessing slow.
 * Null when the read failed: the page then says so instead of guessing.
 * Memoised per request, so the metadata and the page share one lookup.
 */
export const getCrewInvitePreview = cache(async function getCrewInvitePreview(token: string): Promise<CrewInvitePreview | null> {
  if (!isCrewToken(token)) return bare("invalid");
  const limited = await rateLimit({ key: `crew-preview:${clientIp(await headers())}`, ...ACTION_LIMITS.crewPreview });
  if (!limited.ok) return bare("rate_limited");
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("crew_invite_preview", { p_token: token });
  if (error) return null;
  const row = (Array.isArray(data) ? data[0] : data) as PreviewRow | undefined;
  return mapCrewPreview(row);
});

/* ------------------------------------------------------------------ team page */

export type CrewInviteView = {
  id: string;
  label: string | null;
  roleTitle: string;
  memberKind: string;
  maxUses: number;
  useCount: number;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
  creatorName: string | null;
  state: CrewInviteState;
  stateLabel: string;
  progressLabel: string;
};

export type CrewTeam = {
  roster: CrewRoster;
  invites: CrewInviteView[];
  /** The business has a GST or KYC check (and is not demonstration data), so it can confirm roles. */
  canConfirm: boolean;
  /** A read failed: the page shows a notice instead of an empty team. */
  failed: boolean;
};

type MemberRow = {
  id: string;
  profile_id: string;
  org_role: string;
  invite_status: string;
  member_kind: string | null;
  role_title: string | null;
  visibility: string;
  created_at: string;
  public_profiles: { full_name: string | null; handle: string | null; avatar_path: string | null } | null;
};

type RoleRow = {
  membership_id: string;
  profile_id: string;
  experience_id: string;
  title: string;
  start_date: string | null;
  end_date: string | null;
  confirmed: boolean | null;
  confirmed_at: string | null;
};

type InviteRow = {
  id: string;
  label: string | null;
  role_title: string;
  member_kind: string;
  max_uses: number;
  use_count: number;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
  created_by: string;
};

function memberRow(row: MemberRow): CrewMemberRow {
  return {
    membershipId: row.id,
    profileId: row.profile_id,
    fullName: row.public_profiles?.full_name ?? null,
    handle: row.public_profiles?.handle ?? null,
    avatarPath: row.public_profiles?.avatar_path ?? null,
    orgRole: row.org_role,
    inviteStatus: row.invite_status,
    memberKind: row.member_kind,
    roleTitle: row.role_title,
    visibility: row.visibility,
    createdAt: row.created_at,
  };
}

function roleRow(row: RoleRow): CrewRoleRow {
  return {
    membershipId: row.membership_id,
    profileId: row.profile_id,
    experienceId: row.experience_id,
    title: row.title,
    startDate: row.start_date,
    endDate: row.end_date,
    confirmed: Boolean(row.confirmed),
    confirmedAt: row.confirmed ? row.confirmed_at : null,
  };
}

/**
 * The team, its roles at this organisation and its invite links, for the
 * organisation's owners and admins (the database returns nothing to anyone
 * else). Call only when crewInvitesAvailable().
 */
export async function loadCrewTeam(organisationId: string, viewerId: string | null, now: number = Date.now()): Promise<CrewTeam> {
  const empty: CrewTeam = { roster: buildCrewRoster({ members: [], roles: [], viewerId }), invites: [], canConfirm: false, failed: true };
  if (!isUuidSyntax(organisationId)) return empty;
  const supabase = await createServerSupabase();
  if (!supabase) return empty;

  const [members, roles, invites, org] = await Promise.all([
    supabase
      .from("organisation_members")
      .select("id, profile_id, org_role, invite_status, member_kind, role_title, visibility, created_at, public_profiles(full_name, handle, avatar_path)")
      .eq("organisation_id", organisationId)
      .in("invite_status", ["active", "invited"])
      .order("created_at", { ascending: true })
      .limit(500),
    supabase.rpc("crew_team_roles", { p_organisation_id: organisationId }),
    supabase
      .from("organisation_invites")
      .select("id, label, role_title, member_kind, max_uses, use_count, expires_at, revoked_at, created_at, created_by")
      .eq("organisation_id", organisationId)
      .order("created_at", { ascending: false })
      .limit(60),
    supabase.from("organisations").select("gst_verified, kyc_verified").eq("id", organisationId).maybeSingle(),
  ]);
  if (members.error || roles.error || invites.error || org.error) return empty;

  const memberRows = ((members.data ?? []) as unknown as MemberRow[]).map(memberRow);
  const roster = buildCrewRoster({
    members: memberRows,
    roles: ((roles.data ?? []) as RoleRow[]).map(roleRow),
    viewerId,
  });

  const names = new Map(memberRows.map((row) => [row.profileId, row.fullName?.trim() || null]));
  const inviteRows = (invites.data ?? []) as InviteRow[];
  const missing = [...new Set(inviteRows.map((row) => row.created_by).filter((id) => !names.has(id) && isUuidSyntax(id)))];
  if (missing.length > 0) {
    const creators = await supabase.from("public_profiles").select("id, full_name").in("id", missing);
    for (const row of (creators.data ?? []) as { id: string; full_name: string | null }[]) {
      names.set(row.id, row.full_name?.trim() || null);
    }
  }

  const inviteViews: CrewInviteView[] = inviteRows
    .map((row) => {
      const base = {
        revokedAt: row.revoked_at,
        useCount: row.use_count,
        maxUses: row.max_uses,
        expiresAt: row.expires_at,
      };
      const state = crewInviteState(base, now);
      return {
        id: row.id,
        label: row.label,
        roleTitle: row.role_title,
        memberKind: row.member_kind,
        maxUses: row.max_uses,
        useCount: row.use_count,
        expiresAt: row.expires_at,
        revokedAt: row.revoked_at,
        createdAt: row.created_at,
        creatorName: names.get(row.created_by) ?? null,
        state,
        stateLabel: crewInviteStateLabel(state, base),
        progressLabel: crewInviteProgressLabel(row.use_count, row.max_uses),
      };
    })
    // Open links first, then the rest, newest first within each.
    .sort((a, b) => Number(b.state === "open") - Number(a.state === "open"));

  const checks = org.data as { gst_verified: boolean | null; kyc_verified: boolean | null } | null;
  const canConfirm = !isDemoRecordId(organisationId) && Boolean(checks?.gst_verified || checks?.kyc_verified);
  return { roster, invites: inviteViews, canConfirm, failed: false };
}
