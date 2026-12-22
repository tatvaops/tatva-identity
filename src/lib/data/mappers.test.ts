import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { mapCert, mapExperience, mapProject, mapPublicProfile, mapSkill } from "@/lib/data/mappers";

const DEMO_PERSON = "a0000000-0000-4000-8000-000000000001";
const DEMO_PROJECT = "c0000000-0000-4000-8000-000000000001";

function profileRow(id: string): Parameters<typeof mapPublicProfile>[0] {
  return {
    id,
    handle: "asha",
    full_name: "Asha Rao",
    occupation_mode: "professional",
    country: "IN",
    availability_status: "open_to_work",
    identity_verified: true,
    employment_verified: true,
    trade_verified: true,
  } as unknown as Parameters<typeof mapPublicProfile>[0];
}

function projectRow(id: string): Parameters<typeof mapProject>[0] {
  return {
    id,
    slug: "tower",
    name: "Tower",
    summary: null,
    project_type: "residential",
    status: "completed",
    city: "Pune",
    locality: null,
    verified: true,
    client_organisation_id: null,
    main_contractor_id: null,
  };
}

describe("stored checks reach the pages only for live records", () => {
  it("keeps a live person's identity, employment and trade checks", () => {
    const person = mapPublicProfile(profileRow(randomUUID()));
    assert.deepEqual([person.identityVerified, person.employmentVerified, person.tradeVerified], [true, true, true]);
  });

  it("drops them for a demonstration person", () => {
    const person = mapPublicProfile(profileRow(DEMO_PERSON));
    assert.deepEqual([person.identityVerified, person.employmentVerified, person.tradeVerified], [false, false, false]);
  });

  it("drops the verified mark on a demonstration project only", () => {
    assert.equal(mapProject(projectRow(randomUUID())).verified, true);
    assert.equal(mapProject(projectRow(DEMO_PROJECT)).verified, false);
  });

  it("shows a demonstration person's role, skill and credential as self declared", () => {
    const role = { id: "1", title: "Site engineer", organisation_id: null, organisation_name_text: null, location_label: null, start_date: null, end_date: null, source: "organisation_verified", responsibilities: null };
    const skill = { id: "2", verification_level: "tatva_verified", rating: null, skills: { name: "Joinery" } };
    const credential = { id: "3", name: "Safety card", issuer: null, issue_date: null, expiry_date: null, credential_id_public: null, verification_state: "verified" };

    assert.equal(mapExperience({ ...role, profile_id: DEMO_PERSON }).source, "self_declared");
    assert.equal(mapSkill({ ...skill, profile_id: DEMO_PERSON }).verificationLevel, "self_declared");
    assert.equal(mapCert({ ...credential, profile_id: DEMO_PERSON }).verificationState, "self_declared");

    const live = randomUUID();
    assert.equal(mapExperience({ ...role, profile_id: live }).source, "organisation_verified");
    assert.equal(mapSkill({ ...skill, profile_id: live }).verificationLevel, "tatva_verified");
    assert.equal(mapCert({ ...credential, profile_id: live }).verificationState, "verified");
  });

  it("maps when the organisation confirmed a role, and never for a self-declared or demonstration one", () => {
    const role = { id: "1", title: "Site engineer", organisation_id: "org", organisation_name_text: "Shree Interiors", location_label: null, start_date: "2024-01-01", end_date: null, responsibilities: null };
    const confirmedAt = "2026-12-22T10:00:00Z";
    const live = randomUUID();
    assert.equal(mapExperience({ ...role, profile_id: live, source: "organisation_verified", confirmed_at: confirmedAt }).confirmedAt, confirmedAt);
    assert.equal(mapExperience({ ...role, profile_id: live, source: "self_declared", confirmed_at: confirmedAt }).confirmedAt, null);
    assert.equal(mapExperience({ ...role, profile_id: DEMO_PERSON, source: "organisation_verified", confirmed_at: confirmedAt }).confirmedAt, null);
    // Before the crew migration the column is absent.
    assert.equal(mapExperience({ ...role, profile_id: live, source: "organisation_verified" }).confirmedAt, null);
  });
});
