import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeBreakdown, passportBreakdown } from "./insights-ui-breakdown";
import { calculatePassportStrength, passportProgress, type PassportComponent } from "./passport-strength";

const item = (id: string, status: PassportComponent["status"]): PassportComponent => ({
  id,
  label: id,
  complete: status !== "not_provided",
  status,
  detail: "",
});

describe("passport breakdown", () => {
  it("counts items by status and picks the first missing one", () => {
    const breakdown = passportBreakdown([
      item("identity", "verified"),
      item("skills", "present"),
      item("photo", "not_provided"),
      item("projects", "not_provided"),
    ]);
    assert.equal(breakdown.verified, 1);
    assert.equal(breakdown.added, 1);
    assert.equal(breakdown.missing, 2);
    assert.equal(breakdown.total, 4);
    assert.equal(breakdown.nextStep?.id, "photo");
    assert.equal(describeBreakdown(breakdown), "1 of 4 sections verified, 1 added without verification, 2 missing.");
  });

  it("counts a verified section that is not complete as missing, and leaves out the optional sections", () => {
    const breakdown = passportBreakdown([
      { ...item("identity", "verified"), complete: false },
      item("headline", "present"),
      item("education", "present"),
      item("references", "not_provided"),
    ]);
    assert.equal(breakdown.verified, 0);
    assert.equal(breakdown.added, 1);
    assert.equal(breakdown.missing, 1);
    assert.equal(breakdown.total, 2);
    assert.equal(breakdown.nextStep?.id, "identity");
  });

  it("agrees with the progress card above it: identity checked but no photo", () => {
    const strength = calculatePassportStrength({
      identityVerified: true,
      employmentVerified: true,
      skillCount: 3,
      publicCredentialCount: 2,
      projectCount: 2,
      recommendationCount: 1,
      hasName: true,
      hasPhoto: false,
      hasHeadline: true,
      hasLocation: true,
      experienceCount: 2,
      educationCount: 1,
    });
    const progress = passportProgress(strength);
    const breakdown = passportBreakdown(strength.components);
    // The card reads "6 of 7 sections filled in", with the identity photo as the next step.
    assert.equal(progress.done, 6);
    assert.equal(progress.total, 7);
    assert.equal(breakdown.total, progress.total);
    assert.equal(breakdown.verified + breakdown.added, progress.done);
    assert.equal(breakdown.missing, progress.missing.length);
    assert.equal(breakdown.nextStep?.id, progress.next?.id);
    assert.deepEqual(
      { verified: breakdown.verified, added: breakdown.added, missing: breakdown.missing },
      { verified: 1, added: 5, missing: 1 },
    );
    assert.equal(describeBreakdown(breakdown), "1 of 7 sections verified, 5 added without verification, 1 missing.");
  });

  it("counts the skill, credential and project checks as verified and still agrees with the progress card", () => {
    const input = {
      identityVerified: false,
      employmentVerified: false,
      skillCount: 3,
      publicCredentialCount: 2,
      projectCount: 1,
      recommendationCount: 0,
      hasName: true,
      hasPhoto: true,
      hasHeadline: true,
      hasLocation: false,
      experienceCount: 1,
      verifiedSkillCount: 1,
      verifiedCredentialCount: 2,
      verifiedProjectCount: 1,
    };
    const strength = calculatePassportStrength(input);
    const progress = passportProgress(strength);
    const breakdown = passportBreakdown(strength.components);
    assert.deepEqual(
      { verified: breakdown.verified, added: breakdown.added, missing: breakdown.missing },
      { verified: 3, added: 3, missing: 1 },
    );
    assert.equal(breakdown.missing, progress.missing.length);
    assert.equal(breakdown.verified + breakdown.added, progress.done);
    assert.equal(describeBreakdown(breakdown), "3 of 7 sections verified, 3 added without verification, 1 missing.");

    // A trade check with no skills listed is a check on record and a gap at once: missing, as on the card.
    const tradeOnly = calculatePassportStrength({ ...input, skillCount: 0, verifiedSkillCount: 0, tradeVerified: true });
    const tradeBreakdown = passportBreakdown(tradeOnly.components);
    assert.equal(tradeBreakdown.verified, 2);
    assert.equal(tradeBreakdown.missing, passportProgress(tradeOnly).missing.length);
    assert.equal(tradeBreakdown.nextStep?.id, "location");
  });

  it("is honest when there is nothing to count", () => {
    const breakdown = passportBreakdown([]);
    assert.equal(breakdown.nextStep, null);
    assert.equal(describeBreakdown(breakdown), "No passport sections to show.");
  });
});
