import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  checklistFor,
  employerCheckIsSeparate,
  employerLineState,
  employerConfirmedByOrganisation,
  employmentChecked,
  showCompletenessPercent,
  evidenceCardState,
  employmentSummary,
  planPassportSections,
  renderedSections,
  type PassportSectionInput,
} from "./public-passport-model";
import { calculatePassportStrength } from "@/lib/domain/passport-strength";
import type { Experience } from "@/lib/types/identity";

function role(id: string, source: Experience["source"]): Experience {
  return {
    id,
    profileId: "p1",
    title: `Role ${id}`,
    organisationId: null,
    organisationNameText: "Org",
    locationLabel: null,
    startDate: null,
    endDate: null,
    isCurrent: false,
    source,
    responsibilities: [],
  };
}

const EMPTY: PassportSectionInput = {
  identityVerified: false,
  hasAbout: false,
  headerStatesUnverified: true,
  employment: { kind: "empty" },
  hasEmployer: false,
  skillCount: 0,
  projectCount: 0,
  credentialCount: 0,
  educationCount: 0,
  referenceCount: 0,
  availabilityVisible: true,
  availabilityInformative: false,
  failed: {},
};

function shownIds(input: PassportSectionInput) {
  return renderedSections(planPassportSections(input)).map((s) => `${s.id}:${s.state}`);
}

describe("employmentSummary", () => {
  it("never reports 'no employment' when the profile carries a completed employment check", () => {
    assert.deepEqual(employmentSummary({ employmentVerified: true, experiences: [], failed: false }), { kind: "verified_only" });
  });

  it("is empty only when there is no check and no role", () => {
    assert.deepEqual(employmentSummary({ employmentVerified: false, experiences: [], failed: false }), { kind: "empty" });
  });

  it("lists organisation-verified roles in preference to self-declared ones", () => {
    const summary = employmentSummary({
      employmentVerified: false,
      experiences: [role("a", "self_declared"), role("b", "organisation_verified")],
      failed: false,
    });
    assert.equal(summary.kind, "roles");
    assert.ok(summary.kind === "roles" && summary.onlyVerified);
    assert.deepEqual(summary.kind === "roles" ? summary.roles.map((r) => r.id) : [], ["b"]);
  });

  it("lists self-declared roles as self-declared and does not upgrade them", () => {
    const summary = employmentSummary({ employmentVerified: false, experiences: [role("a", "self_declared")], failed: false });
    assert.ok(summary.kind === "roles" && !summary.onlyVerified && !summary.profileVerified);
    assert.equal(employmentChecked(false, summary), false);
  });

  it("treats a failed read as unavailable, not as empty, and keeps the profile check", () => {
    assert.deepEqual(employmentSummary({ employmentVerified: false, experiences: [], failed: true }), {
      kind: "unavailable",
      profileVerified: false,
    });
    assert.deepEqual(employmentSummary({ employmentVerified: true, experiences: [], failed: true }), {
      kind: "unavailable",
      profileVerified: true,
    });
  });

  it("counts employment as checked from the flag or an organisation-verified role only", () => {
    assert.equal(employmentChecked(true, { kind: "verified_only" }), true);
    assert.equal(employmentChecked(false, { kind: "empty" }), false);
    assert.equal(employmentChecked(false, { kind: "unavailable", profileVerified: false }), false);
    const verified = employmentSummary({ employmentVerified: false, experiences: [role("b", "organisation_verified")], failed: false });
    assert.equal(employmentChecked(false, verified), true);
  });
});

describe("planPassportSections", () => {
  it("renders no sections for an empty unverified passport (the header already says so)", () => {
    assert.deepEqual(shownIds(EMPTY), []);
  });

  it("keeps the identity statement when the header does not carry it", () => {
    assert.deepEqual(shownIds({ ...EMPTY, headerStatesUnverified: false }), ["identity:shown"]);
    // The about text has its own section and does not pull the identity statement onto the page.
    assert.deepEqual(shownIds({ ...EMPTY, hasAbout: true }), ["about:shown"]);
    assert.deepEqual(shownIds({ ...EMPTY, hasAbout: true, identityVerified: true, headerStatesUnverified: false }), [
      "about:shown",
      "identity:shown",
    ]);
    assert.deepEqual(shownIds({ ...EMPTY, identityVerified: true, headerStatesUnverified: false }), ["identity:shown"]);
  });

  it("shows employment for a verified profile with no listed roles", () => {
    assert.deepEqual(
      shownIds({ ...EMPTY, identityVerified: true, headerStatesUnverified: false, employment: { kind: "verified_only" } }),
      ["identity:shown", "employment:shown"],
    );
  });

  it("shows employment when only a current organisation can be named", () => {
    assert.deepEqual(shownIds({ ...EMPTY, hasEmployer: true }), ["employment:shown"]);
  });

  it("shows sections with content, in page order, and omits the rest", () => {
    assert.deepEqual(
      shownIds({ ...EMPTY, skillCount: 2, credentialCount: 1, referenceCount: 1, availabilityInformative: true }),
      ["skills:shown", "credentials:shown", "references:shown", "availability:shown"],
    );
  });

  it("marks failed reads as unavailable instead of dropping them as empty", () => {
    assert.deepEqual(
      shownIds({
        ...EMPTY,
        employment: { kind: "unavailable", profileVerified: false },
        failed: { skills: true, credentials: true },
      }),
      ["employment:unavailable", "skills:unavailable", "credentials:unavailable"],
    );
  });

  it("never shows availability the owner keeps private", () => {
    assert.deepEqual(shownIds({ ...EMPTY, availabilityVisible: false, availabilityInformative: true }), []);
  });
});

describe("checklistFor", () => {
  const strength = calculatePassportStrength({
    identityVerified: true,
    employmentVerified: false,
    skillCount: 0,
    publicCredentialCount: 0,
    projectCount: 0,
    recommendationCount: 0,
    hasHeadline: true,
    experienceCount: 0,
  });

  it("shows visitors only verified and present rows", () => {
    const rows = checklistFor(strength.components, { isOwner: false, unavailable: new Set() });
    assert.deepEqual(rows.map((r) => r.id), ["identity", "headline"]);
  });

  it("keeps the full to-do list for the owner", () => {
    const rows = checklistFor(strength.components, { isOwner: true, unavailable: new Set() });
    assert.equal(rows.length, strength.components.length);
  });

  it("drops rows whose read failed, even for the owner, but keeps verified ones", () => {
    const rows = checklistFor(strength.components, { isOwner: true, unavailable: new Set(["skills", "identity"]) });
    assert.ok(!rows.some((r) => r.id === "skills"));
    assert.ok(rows.some((r) => r.id === "identity"));
  });
});

describe("evidenceCardState", () => {
  // A new member with a name only: no photo, headline, city, skills or checks.
  const bare = calculatePassportStrength({
    identityVerified: false,
    employmentVerified: false,
    skillCount: 0,
    publicCredentialCount: 0,
    projectCount: 0,
    recommendationCount: 0,
    hasName: true,
    hasPhoto: false,
    hasHeadline: false,
    hasLocation: false,
    experienceCount: 0,
    educationCount: 0,
  });
  const visitorRows = checklistFor(bare.components, { isOwner: false, unavailable: new Set() }).length;
  const stateFor = (input: PassportSectionInput) =>
    evidenceCardState({
      anyFailed: false,
      checklistCount: visitorRows,
      renderedSectionCount: renderedSections(planPassportSections(input)).length,
    });

  it("has no visitor checklist rows for a bare profile (the premise of the cases below)", () => {
    assert.equal(visitorRows, 0);
  });

  it("says the passport is empty only when nothing renders", () => {
    assert.equal(stateFor(EMPTY), "nothing_public");
  });

  it("does not call the passport empty when only the about text is public", () => {
    assert.equal(stateFor({ ...EMPTY, hasAbout: true }), "no_checks");
  });

  it("does not call the passport empty when only availability is public", () => {
    assert.equal(stateFor({ ...EMPTY, availabilityInformative: true }), "no_checks");
  });

  it("does not call the passport empty when only a current organisation is public", () => {
    assert.equal(stateFor({ ...EMPTY, hasEmployer: true }), "no_checks");
  });

  it("keeps the checklist on a partial read and replaces the card only when no row survives", () => {
    assert.equal(evidenceCardState({ anyFailed: true, checklistCount: 3, renderedSectionCount: 2 }), "checklist");
    assert.equal(evidenceCardState({ anyFailed: true, checklistCount: 0, renderedSectionCount: 2 }), "unavailable");
    assert.equal(evidenceCardState({ anyFailed: true, checklistCount: 0, renderedSectionCount: 0 }), "unavailable");
    assert.equal(evidenceCardState({ anyFailed: false, checklistCount: 1, renderedSectionCount: 0 }), "checklist");
  });
});

describe("showCompletenessPercent", () => {
  it("prints the share only when every section was read and none is withheld", () => {
    assert.equal(showCompletenessPercent({ anyFailed: false, withheld: {} }), true);
    assert.equal(showCompletenessPercent({ anyFailed: false, withheld: undefined }), true);
    assert.equal(showCompletenessPercent({ anyFailed: false, withheld: { experiences: false, projects: false } }), true);
  });

  it("drops the share when a read failed", () => {
    assert.equal(showCompletenessPercent({ anyFailed: true, withheld: {} }), false);
  });

  it("drops the share when the owner withholds a section from this viewer", () => {
    assert.equal(showCompletenessPercent({ anyFailed: false, withheld: { experiences: true } }), false);
    assert.equal(showCompletenessPercent({ anyFailed: false, withheld: { experiences: false, projects: true } }), false);
  });
});

describe("employerConfirmedByOrganisation", () => {
  const current = (source: Experience["source"], organisationId: string | null, isCurrent = true) => ({
    ...role("x", source),
    organisationId,
    isCurrent,
  });

  it("is true only for a current role that organisation confirmed", () => {
    assert.equal(employerConfirmedByOrganisation([current("organisation_verified", "org-1")], "org-1"), true);
  });

  it("treats a self-declared role, a past role or another organisation as not confirmed", () => {
    assert.equal(employerConfirmedByOrganisation([current("self_declared", "org-1")], "org-1"), false);
    assert.equal(employerConfirmedByOrganisation([current("organisation_verified", "org-1", false)], "org-1"), false);
    assert.equal(employerConfirmedByOrganisation([current("organisation_verified", "org-2")], "org-1"), false);
  });

  it("is false with no roles or no organisation", () => {
    assert.equal(employerConfirmedByOrganisation([], "org-1"), false);
    assert.equal(employerConfirmedByOrganisation([current("organisation_verified", null)], null), false);
  });
});

describe("employerLineState", () => {
  const current = (source: Experience["source"]) => ({ ...role("x", source), organisationId: "org-1", isCurrent: true });

  it("says confirmed only when that organisation confirmed the current role", () => {
    assert.equal(
      employerLineState({ experiences: [current("organisation_verified")], organisationId: "org-1", rolesFailed: false }),
      "confirmed",
    );
    assert.equal(
      employerLineState({ experiences: [current("self_declared")], organisationId: "org-1", rolesFailed: false }),
      "self_listed",
    );
    assert.equal(employerLineState({ experiences: [], organisationId: "org-1", rolesFailed: false }), "self_listed");
  });

  it("claims nothing while the roles could not be read", () => {
    assert.equal(employerLineState({ experiences: [], organisationId: "org-1", rolesFailed: true }), "unknown");
  });
});

describe("employerCheckIsSeparate", () => {
  it("separates the profile-level check from the listed organisation", () => {
    assert.equal(employerCheckIsSeparate({ kind: "verified_only" }), true);
    assert.equal(employerCheckIsSeparate({ kind: "unavailable", profileVerified: true }), true);
    assert.equal(
      employerCheckIsSeparate({ kind: "roles", roles: [role("a", "self_declared")], onlyVerified: false, profileVerified: true }),
      true,
    );
  });

  it("makes no reference to a check when no profile-level statement is on the page", () => {
    assert.equal(employerCheckIsSeparate({ kind: "empty" }), false);
    assert.equal(employerCheckIsSeparate({ kind: "unavailable", profileVerified: false }), false);
    assert.equal(
      employerCheckIsSeparate({ kind: "roles", roles: [role("a", "self_declared")], onlyVerified: false, profileVerified: false }),
      false,
    );
    assert.equal(
      employerCheckIsSeparate({ kind: "roles", roles: [role("b", "organisation_verified")], onlyVerified: true, profileVerified: true }),
      false,
    );
  });
});
