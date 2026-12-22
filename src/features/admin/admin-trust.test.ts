import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  accountCreationOutcome,
  consoleRefusalMessage,
  contributorState,
  gstinCheckDigit,
  isOrganisationCheck,
  isProfileCheck,
  isUuid,
  parseBoundedNumber,
  parseEvidenceNote,
  parseOptionalWebsite,
  parseGstin,
  parseOptionalText,
  profileFlagForKind,
  verificationApproval,
  verificationKindLabel,
} from "./admin-trust";

describe("evidence notes", () => {
  it("require at least ten characters of real text and collapse whitespace", () => {
    assert.equal(parseEvidenceNote("").ok, false);
    assert.equal(parseEvidenceNote("   ok     ").ok, false);
    assert.equal(parseEvidenceNote(undefined).ok, false);
    assert.deepEqual(parseEvidenceNote("  Called   the site\nsupervisor  "), { ok: true, value: "Called the site supervisor" });
  });

  it("are capped", () => {
    assert.equal(parseEvidenceNote("x".repeat(1001)).ok, false);
    assert.equal(parseEvidenceNote("x".repeat(1000)).ok, true);
  });
});

describe("bounded numbers", () => {
  const pct = { min: 0, max: 100, label: "On-time %" };
  it("treat empty as not given", () => {
    assert.deepEqual(parseBoundedNumber("", pct), { ok: true, value: null });
    assert.deepEqual(parseBoundedNumber("  ", pct), { ok: true, value: null });
  });
  it("reject out-of-range, non-numeric and fractional-when-integer input", () => {
    assert.equal(parseBoundedNumber("101", pct).ok, false);
    assert.equal(parseBoundedNumber("-1", pct).ok, false);
    assert.equal(parseBoundedNumber("9.99", { min: 0, max: 5, label: "Quality" }).ok, false);
    assert.equal(parseBoundedNumber("1e3", pct).ok, false);
    assert.equal(parseBoundedNumber("abc", pct).ok, false);
    assert.equal(parseBoundedNumber("2.5", { min: 0, max: 10, integer: true, label: "Count" }).ok, false);
  });
  it("accept values inside the bounds", () => {
    assert.deepEqual(parseBoundedNumber("92.5", pct), { ok: true, value: 92.5 });
    assert.deepEqual(parseBoundedNumber("4.5", { min: 0, max: 5, label: "Quality" }), { ok: true, value: 4.5 });
  });
});

describe("optional text", () => {
  it("is null when empty and refused when too long", () => {
    assert.deepEqual(parseOptionalText("  ", 10, "Role"), { ok: true, value: null });
    assert.equal(parseOptionalText("x".repeat(11), 10, "Role").ok, false);
    assert.deepEqual(parseOptionalText(" Site lead ", 10, "Role"), { ok: true, value: "Site lead" });
  });
});

describe("verification kinds", () => {
  it("map only identity, employment and trade to a passport flag", () => {
    assert.equal(profileFlagForKind("identity"), "identity_verified");
    assert.equal(profileFlagForKind("employment"), "employment_verified");
    assert.equal(profileFlagForKind("trade"), "trade_verified");
    for (const kind of ["skill", "credential", "project", "tatva", "admin_hidden", ""]) {
      assert.equal(profileFlagForKind(kind), null, kind);
    }
    assert.equal(isProfileCheck("trade"), true);
    assert.equal(isProfileCheck("skill"), false);
  });

  it("explain why a request cannot be approved", () => {
    const id = "6f0c1d3e-1111-4111-8111-111111111111";
    assert.deepEqual(verificationApproval({ kind: "identity", profile_id: id }), { approvable: true, reason: null });
    const skill = verificationApproval({ kind: "skill", profile_id: id });
    assert.equal(skill.approvable, false);
    assert.match(skill.reason ?? "", /Skill requests have no passport flag/);
    const org = verificationApproval({ kind: "identity", profile_id: null });
    assert.equal(org.approvable, false);
    assert.match(org.reason ?? "", /organisation page/);
  });

  it("label kinds for people", () => {
    assert.equal(verificationKindLabel("employment"), "Employment");
    assert.equal(verificationKindLabel("something-else"), "Verification");
  });

  it("turn every database refusal into an operator sentence", () => {
    for (const reason of ["not_found", "not_pending", "unsupported_kind", "no_profile", "evidence_required", "invalid_gstin", "unchanged"]) {
      assert.doesNotMatch(consoleRefusalMessage(reason), /Try again/, reason);
    }
    assert.match(consoleRefusalMessage(undefined), /Try again/);
  });
});

describe("GSTIN", () => {
  it("validates the shape and the check digit", () => {
    assert.equal(gstinCheckDigit("27AAPFU0939F1Z"), "V");
    assert.deepEqual(parseGstin(" 27aapfu0939f1zv "), { ok: true, value: "27AAPFU0939F1ZV" });
    assert.equal(parseGstin("27AAPFU0939F1ZW").ok, false);
    assert.equal(parseGstin("27AAPFU0939F1Z").ok, false);
    assert.equal(parseGstin("AAAAAAAAAAAAAAA").ok, false);
  });
  it("is optional", () => {
    assert.deepEqual(parseGstin(""), { ok: true, value: null });
  });
  it("only GST and KYC are organisation checks", () => {
    assert.equal(isOrganisationCheck("gst"), true);
    assert.equal(isOrganisationCheck("kyc"), true);
    assert.equal(isOrganisationCheck("pan"), false);
  });
});

describe("misc", () => {
  it("recognises uuids", () => {
    assert.equal(isUuid("6f0c1d3e-1111-4111-8111-111111111111"), true);
    assert.equal(isUuid("6f0c1d3e-1111-4111-8111-11111111111"), false);
    assert.equal(isUuid(42), false);
  });
  it("describes contributor consent", () => {
    assert.deepEqual(contributorState(true), { label: "Accepted", pending: false });
    assert.equal(contributorState(false).pending, true);
  });
});

describe("creating a person from the console", () => {
  it("never adopts an account that already exists", () => {
    assert.deepEqual(accountCreationOutcome({ error: { message: "A user with this phone number has already been registered" }, userId: null }), {
      status: "exists",
    });
    assert.deepEqual(accountCreationOutcome({ error: { message: "Email address already exists" }, userId: "x" }), { status: "exists" });
  });
  it("creates when the provider returns a new id, and retries other failures", () => {
    assert.deepEqual(accountCreationOutcome({ error: null, userId: "abc" }), { status: "created", id: "abc" });
    assert.deepEqual(accountCreationOutcome({ error: { message: "Phone provider disabled" }, userId: null }), { status: "retry" });
    assert.deepEqual(accountCreationOutcome({ error: null, userId: null }), { status: "retry" });
  });
});

describe("parseOptionalWebsite", () => {
  it("clears on empty input", () => {
    assert.deepEqual(parseOptionalWebsite("  "), { ok: true, value: null });
    assert.deepEqual(parseOptionalWebsite(undefined), { ok: true, value: null });
  });

  it("keeps https websites and puts https:// in front of a bare domain", () => {
    assert.deepEqual(parseOptionalWebsite("https://acme.in/about"), { ok: true, value: "https://acme.in/about" });
    assert.deepEqual(parseOptionalWebsite("www.acme.in"), { ok: true, value: "https://www.acme.in/" });
    assert.deepEqual(parseOptionalWebsite(" acme.co.in/studio "), { ok: true, value: "https://acme.co.in/studio" });
  });

  it("refuses other schemes and things that are not websites", () => {
    for (const bad of ["http://acme.in", "ftp://acme.in", "javascript:alert(1)", "mailto:a@acme.in", "orgs/1/logo.png", "acme", "acme in", "https://", "https://user:pw@acme.in"]) {
      assert.equal(parseOptionalWebsite(bad).ok, false, bad);
    }
  });
});
