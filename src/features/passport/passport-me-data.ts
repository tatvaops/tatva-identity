import type { PassportSiteSkill, PassportWorkPhoto } from "@/features/passport/passport-entries";
import { countProfileDocuments } from "@/features/passport/vault-count";
import { PROJECT_PENDING_MENTIONS_KEY } from "@/features/projects/project-flags";
import { listPortfoliosForProfiles } from "@/lib/data/identiti";
import {
  listExperiences,
  listOptedInProjects,
  listProfileSkills,
  listPublicCertifications,
  listRecommendations,
} from "@/lib/data/network";
import { listPendingProjectMentions, type PendingProjectMention } from "@/lib/data/project-mentions";
import type { ListResult } from "@/lib/data/query";
import {
  listEducation,
  listEvidence,
  listIncomingRecommendationRequests,
  listOwnCheckRequests,
  listProfileServices,
  type IncomingRecommendationRequest,
  type OwnCheckRequest,
} from "@/lib/data/workspace";
import type { PassportMeSection } from "@/lib/domain/passport-ui-helpers";
import { isFeatureEnabled } from "@/lib/features/flags";
import { createServerSupabase } from "@/lib/supabase/server";
import { loadLinkedTatvaProjects, type LinkedTatvaProject } from "@/lib/tatva-ops/linked-projects";
import type {
  EvidenceItem,
  Experience,
  NetworkProject,
  ProfileCertification,
  ProfileEducation,
  ProfileService,
  ProfileSkill,
  RecommendationRow,
} from "@/lib/types/identity";

/**
 * Everything the member's own passport page reads, with each read's outcome. A failed read is
 * kept apart from an empty one (`failed`), so the page never shows "none" or a zero for a list it
 * could not load.
 */

/** Feature key (registered in src/lib/features/registry/passport.ts). Off: the previous /passport layout. */
export const PASSPORT_ME_LAYOUT_KEY = "passport-me-layout";

export type Read<T> = { data: T; failed: boolean };

export type PassportMeData = {
  experiences: Read<Experience[]>;
  skills: Read<ProfileSkill[]>;
  certifications: Read<ProfileCertification[]>;
  projects: Read<NetworkProject[]>;
  recommendations: Read<RecommendationRow[]>;
  education: Read<ProfileEducation[]>;
  services: Read<ProfileService[]>;
  evidence: Read<EvidenceItem[]>;
  portfolio: Read<PassportWorkPhoto[]>;
  facts: Read<PassportSiteSkill[]>;
  /** Overview only: people who asked for a recommendation. */
  requests: Read<IncomingRecommendationRequest[]>;
  /** Overview only, and only while projects-pending-mentions is on. */
  mentions: PendingProjectMention[];
  /** Checks this member asked for, newest first. Empty when unread. */
  checkRequests: OwnCheckRequest[];
  /** Files in the private vault; null when the count could not be read. */
  documentCount: number | null;
  /** Projects section only: the TatvaOps projects linked through the mobile sign-in. */
  tatva: { projects: LinkedTatvaProject[]; source: "tatva-ops" | "none" } | null;
};

/** A list this page does not need: empty, and not a failure. */
function notRead<T>(): Read<T[]> {
  return { data: [], failed: false };
}

function fromList<T>(result: ListResult<T>): Read<T[]> {
  return { data: result.data, failed: Boolean(result.meta.error) || !result.meta.configured };
}

/** Work photos, told apart from a failed read (listPortfolio returns [] for both). */
async function readWorkPhotos(profileId: string): Promise<Read<PassportWorkPhoto[]>> {
  try {
    const grouped = await listPortfoliosForProfiles([profileId]);
    return { data: grouped[profileId] ?? [], failed: false };
  } catch {
    return { data: [], failed: true };
  }
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

/** Site skills, told apart from a failed read (listSkillFacts returns [] for both). */
async function readSiteSkills(profileId: string): Promise<Read<PassportSiteSkill[]>> {
  try {
    const supabase = await createServerSupabase();
    if (!supabase) return { data: [], failed: true };
    const { data, error } = await supabase.from("skill_passport_facts").select("*").eq("profile_id", profileId);
    if (error) return { data: [], failed: true };
    const rows = (data ?? []) as Array<Record<string, unknown>>;
    return {
      failed: false,
      data: rows
        .map((row) => ({
          id: String(row.id ?? ""),
          skill_name: text(row.skill_name) ?? "",
          proficiency: text(row.proficiency),
          years_experience: typeof row.years_experience === "number" ? row.years_experience : null,
          verified_projects: typeof row.verified_projects === "number" ? row.verified_projects : 0,
          tools_owned: Array.isArray(row.tools_owned)
            ? row.tools_owned.filter((tool): tool is string => typeof tool === "string")
            : null,
        }))
        .filter((fact) => fact.id && fact.skill_name),
    };
  } catch {
    return { data: [], failed: true };
  }
}

async function readMentions(profileId: string): Promise<PendingProjectMention[]> {
  if (!(await isFeatureEnabled(PROJECT_PENDING_MENTIONS_KEY))) return [];
  return listPendingProjectMentions(profileId);
}

export async function loadPassportMe(profileId: string, section: "identity" | PassportMeSection): Promise<PassportMeData> {
  const overview = section === "identity";
  const [
    experiences,
    skills,
    certifications,
    projects,
    recommendations,
    education,
    services,
    evidence,
    portfolio,
    facts,
    requests,
    mentions,
    checkRequests,
    documentCount,
    tatva,
  ] = await Promise.all([
    listExperiences(profileId).then(fromList),
    listProfileSkills(profileId).then(fromList),
    listPublicCertifications(profileId).then(fromList),
    listOptedInProjects(profileId).then(fromList),
    listRecommendations(profileId).then(fromList),
    listEducation(profileId).then(fromList),
    listProfileServices(profileId).then(fromList),
    listEvidence(profileId).then(fromList),
    readWorkPhotos(profileId),
    readSiteSkills(profileId),
    overview ? listIncomingRecommendationRequests(profileId).then(fromList) : notRead<IncomingRecommendationRequest>(),
    overview ? readMentions(profileId) : [],
    listOwnCheckRequests(profileId),
    countProfileDocuments(profileId),
    section === "projects" ? loadLinkedTatvaProjects().catch(() => null) : null,
  ]);
  return {
    experiences,
    skills,
    certifications,
    projects,
    recommendations,
    education,
    services,
    evidence,
    portfolio,
    facts,
    requests,
    mentions,
    checkRequests,
    documentCount,
    tatva: tatva ? { projects: tatva.projects, source: tatva.source } : null,
  };
}
