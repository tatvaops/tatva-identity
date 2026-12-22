import type { PassportMeData } from "@/features/passport/passport-me-data";
import { editableCredential, type PassportEntryEdit } from "@/lib/data/profile-write";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { calculatePassportStrength, type PassportStrength } from "@/lib/domain/passport-strength";
import {
  credentialAlertCounts,
  credentialExpiryAlerts,
  expiryPhrase,
  type SectionCounts,
} from "@/lib/domain/passport-ui-helpers";
import { isNamedProfile } from "@/lib/domain/unnamed-profile";
import type { PublicProfile } from "@/lib/types/identity";

/*
 * Pure shaping for the member's own passport (passport-me-layout): the progress input, the
 * section counts and the "Needs you" rows, all from rows the page loaded. Nothing is estimated,
 * and a list that failed to load is never counted as empty.
 */

/** One row of the "Needs you" tray. Plain data: it crosses to the client tray as props. */
export type NeedsYouItem =
  | {
      kind: "mention";
      /** The project_contributors row: what respondToProjectMention answers. */
      id: string;
      project: { name: string; href: string };
      organisation: string | null;
      /** "Role: Site engineer · Pune", when known. */
      detail: string | null;
    }
  | {
      kind: "request";
      id: string;
      person: { id: string; name: string; headline: string | null; avatarPath: string | null; href: string };
      createdAt: string;
    }
  | {
      kind: "renewal";
      /** The credential. */
      id: string;
      name: string;
      issuer: string | null;
      /** "Expired 3 days ago" / "Expires in 20 days", from the date the member entered. */
      phrase: string;
      expired: boolean;
      /** The credential's edit window, or null when it was checked and keeps its words. */
      edit: PassportEntryEdit | null;
    };

const SKILL_CHECKED: ReadonlySet<string> = new Set(["employer_verified", "certification_verified", "tatva_verified"]);

/** The checks a member can ask Tatva for, and whether each is on record. */
function profileChecks(profile: Pick<PublicProfile, "identityVerified" | "employmentVerified" | "tradeVerified">) {
  return [
    { kind: "identity", done: profile.identityVerified },
    { kind: "employment", done: profile.employmentVerified },
    { kind: "trade", done: profile.tradeVerified },
  ];
}

/** Kinds of check the member asked for that still wait for review. */
export function pendingCheckKinds(requests: PassportMeData["checkRequests"]): string[] {
  return [...new Set(requests.filter((request) => request.status === "pending").map((request) => request.kind))];
}

/** The member's progress, read from the same rows the page shows. */
export function passportStrengthFor(profile: PublicProfile, data: PassportMeData): PassportStrength {
  return calculatePassportStrength({
    identityVerified: profile.identityVerified,
    employmentVerified: profile.employmentVerified,
    skillCount: data.skills.data.length,
    publicCredentialCount: data.certifications.data.length,
    projectCount: data.projects.data.length,
    recommendationCount: data.recommendations.data.length,
    hasName: isNamedProfile(profile.fullName),
    hasPhoto: Boolean(profile.avatarPath),
    hasHeadline: Boolean(profile.headline),
    hasLocation: Boolean(profile.city),
    experienceCount: data.experiences.data.length,
    educationCount: data.education.data.length,
    employerConfirmedCount: data.experiences.data.filter((role) => role.source === "organisation_verified").length,
  });
}

/** A list that counts toward progress could not be read, so no percentage is shown. */
export function progressUnavailable(data: PassportMeData): boolean {
  return data.experiences.failed || data.skills.failed || data.projects.failed || data.certifications.failed;
}

export function sectionCounts(
  profile: PublicProfile,
  data: PassportMeData,
  now: Date,
  options: { expiryAlerts: boolean },
): SectionCounts {
  const { experiences, skills, certifications, projects, portfolio, facts, evidence } = data;
  const pending = new Set(pendingCheckKinds(data.checkRequests));
  const checks = profileChecks(profile);
  // Expired and expiring counts are renewal alerts: they follow that switch.
  const alerts = options.expiryAlerts ? credentialAlertCounts(certifications.data, now) : { expired: 0, expiring: 0 };
  return {
    roles: experiences.failed
      ? null
      : {
          total: experiences.data.length,
          employerConfirmed: experiences.data.filter((role) => role.source === "organisation_verified").length,
        },
    skills: skills.failed
      ? null
      : { total: skills.data.length, verified: skills.data.filter((skill) => SKILL_CHECKED.has(skill.verificationLevel)).length },
    evidence:
      portfolio.failed || facts.failed || evidence.failed
        ? null
        : {
            photos: portfolio.data.length,
            siteSkills: facts.data.length,
            items: evidence.data.length,
            verified:
              portfolio.data.filter((photo) => photo.supervisor_verified || photo.brand_verified).length +
              facts.data.filter((fact) => fact.verified_projects > 0).length +
              evidence.data.filter((item) => item.verificationState === "verified").length,
          },
    projects: projects.failed
      ? null
      : { total: projects.data.length, verified: projects.data.filter((project) => project.verified).length },
    credentials: certifications.failed
      ? null
      : {
          total: certifications.data.length,
          ...alerts,
          verified: certifications.data.filter((credential) => credential.verificationState === "verified").length,
        },
    references: data.recommendations.failed ? null : data.recommendations.data.length,
    education: data.education.failed ? null : data.education.data.length,
    services: data.services.failed ? null : data.services.data.length,
    availability: profile.availabilityStatus,
    checks: {
      complete: checks.filter((check) => check.done).length,
      total: checks.length,
      inReview: checks.filter((check) => !check.done && pending.has(check.kind)).length,
    },
    documents: data.documentCount,
  };
}

/**
 * The tray's rows: projects that named the member, then recommendation requests, then
 * credential renewals (only while renewal alerts are on, and never from a failed read).
 */
export function needsYouItems(data: PassportMeData, now: Date, options: { expiryAlerts: boolean }): NeedsYouItem[] {
  const mentions = data.mentions.map(
    (mention): NeedsYouItem => ({
      kind: "mention",
      id: mention.id,
      project: { name: mention.project.name, href: `/projects/${mention.project.slug}` },
      organisation: mention.organisation?.name ?? null,
      detail: [mention.roleTitle ? `Role: ${mention.roleTitle}` : null, mention.project.city].filter(Boolean).join(" · ") || null,
    }),
  );
  const requests = data.requests.data.map(
    (request): NeedsYouItem => ({
      kind: "request",
      id: request.id,
      person: {
        id: request.requester.id,
        name: request.requester.fullName,
        headline: request.requester.headline,
        avatarPath: request.requester.avatarPath,
        href: personPublicHref(request.requester.handle, request.requester.occupationMode),
      },
      createdAt: request.createdAt,
    }),
  );
  const renewals =
    options.expiryAlerts && !data.certifications.failed
      ? credentialExpiryAlerts(data.certifications.data, now).map(
          (alert): NeedsYouItem => ({
            kind: "renewal",
            id: alert.credential.id,
            name: alert.credential.name,
            issuer: alert.credential.issuer,
            phrase: expiryPhrase(alert.expiry) ?? (alert.expiry.kind === "expired" ? "Expired" : "Expires soon"),
            expired: alert.expiry.kind === "expired",
            edit: editableCredential(alert.credential),
          }),
        )
      : [];
  return [...mentions, ...requests, ...renewals];
}
