/**
 * Orchestration for the site gate check, kept free of any database client so
 * it can be tested: the reads are passed in (see load.ts for the real ones).
 */
import { isDemoRecordId } from "@/lib/domain/demo";
import { professionalTitleLabel } from "@/lib/domain/professional-titles";
import { publicViewer, showExperience } from "@/lib/domain/visibility";
import type { PublicProfile } from "@/lib/types/identity";
import {
  buildGateChecklist,
  pickCurrentEmployer,
  summariseGateChecks,
  type GateCheck,
  type GateCredentialInput,
  type GateEmployer,
  type GateExperienceInput,
  type GateSummary,
} from "@/lib/verify-gate/checklist";
import { formatCheckedAt } from "@/lib/verify-gate/credential-status";
import { isGateHandle } from "@/lib/verify-gate/scan";

export type GateSubject = {
  id: string;
  handle: string;
  fullName: string;
  avatarPath: string | null;
  /** Headline, else specialisation, else the title category. Null when none is set. */
  role: string | null;
  employer: GateEmployer | null;
  isDemo: boolean;
  checks: GateCheck[];
  summary: GateSummary;
  /** "14 Dec 2026, 15:42 IST" for people. */
  checkedAt: string;
  /** The same instant as an ISO 8601 string, for the <time> element. */
  checkedAtIso: string;
};

export type GateLoad =
  | { status: "ok"; subject: GateSubject }
  /** The handle was renamed: the caller redirects to the current one. */
  | { status: "moved"; handle: string }
  | { status: "missing" }
  /** Not configured or a read failed: never show a partial checklist. */
  | { status: "unavailable" };

/** A read either answers (possibly with nothing) or fails. */
export type GateRead<T> = { ok: true; data: T } | { ok: false };

/**
 * Every read MUST be anonymous (no viewer session). The public_profiles view
 * lets a signed-in owner read their own admin-hidden row
 * (`not admin_hidden or id = auth.uid()`); that owner exception must never
 * apply at the gate, or a hidden person could show a guard a full result card
 * from their own phone.
 */
export type GateReads = {
  profileByHandle(handle: string): Promise<GateRead<PublicProfile | null>>;
  /** Current handle for a renamed one, or null. */
  renamedHandle(handle: string): Promise<string | null>;
  publicCredentials(profileId: string): Promise<GateRead<GateCredentialInput[]>>;
  experiences(profileId: string): Promise<GateRead<GateExperienceInput[]>>;
  organisationName(organisationId: string): Promise<{ id: string; name: string } | null>;
};

export async function loadGateSubjectWith(reads: GateReads, rawHandle: string, now: Date = new Date()): Promise<GateLoad> {
  if (!isGateHandle(rawHandle)) return { status: "missing" };

  // One retry: a transient read error should not send the guard back to rescan.
  let found = await reads.profileByHandle(rawHandle);
  if (!found.ok) found = await reads.profileByHandle(rawHandle);
  if (!found.ok) return { status: "unavailable" };
  const profile = found.data;
  if (!profile) {
    const moved = await reads.renamedHandle(rawHandle);
    return moved && moved !== rawHandle && isGateHandle(moved) ? { status: "moved", handle: moved } : { status: "missing" };
  }

  const experienceIsPublic = showExperience(profile, publicViewer());
  const [credentials, experiences, organisation] = await Promise.all([
    reads.publicCredentials(profile.id),
    experienceIsPublic ? reads.experiences(profile.id) : null,
    experienceIsPublic && profile.currentOrganisationId ? reads.organisationName(profile.currentOrganisationId) : null,
  ]);
  if (!credentials.ok || (experiences && !experiences.ok)) return { status: "unavailable" };

  const checks = buildGateChecklist({
    identityVerified: profile.identityVerified,
    employmentVerified: profile.employmentVerified,
    credentials: credentials.data,
    now,
  });

  return {
    status: "ok",
    subject: {
      id: profile.id,
      handle: profile.handle,
      fullName: profile.fullName,
      avatarPath: profile.avatarPath,
      role:
        profile.headline?.trim() ||
        profile.specialisation?.trim() ||
        professionalTitleLabel(profile.professionalTitle) ||
        null,
      employer: experiences?.ok ? pickCurrentEmployer(experiences.data, organisation) : null,
      isDemo: isDemoRecordId(profile.id),
      checks,
      summary: summariseGateChecks(checks),
      checkedAt: formatCheckedAt(now),
      checkedAtIso: now.toISOString(),
    },
  };
}
