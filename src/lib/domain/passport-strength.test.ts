import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calculatePassportStrength, initialsFromName, passportProgress, titleInitials } from "./passport-strength";

/** The account the UI audit read: identity checked, everything listed, no photo. */
const AUDITED = {
  identityVerified: true,
  employmentVerified: false,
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
};

describe("passport progress", () => {
  it("is one reading: the same share calculatePassportStrength reports", () => {
    const strength = calculatePassportStrength(AUDITED);
    const progress = passportProgress(strength);
    assert.equal(progress.total, 7);
    assert.equal(progress.done, 6);
    assert.equal(progress.percent, 86);
    assert.equal(strength.completeness, progress.percent);
    assert.deepEqual(passportProgress(strength.components), progress);
  });

  it("names the photo as the gap instead of calling a verified identity done", () => {
    const strength = calculatePassportStrength(AUDITED);
    const identity = strength.components.find((item) => item.id === "identity")!;
    // The check is a fact; the missing photo is a gap. Both are said.
    assert.equal(identity.status, "verified");
    assert.equal(identity.complete, false);
    assert.equal(identity.detail, "Verified · photo missing");
    const progress = passportProgress(strength);
    assert.equal(progress.next?.id, "identity");
    assert.deepEqual(progress.next?.action, {
      label: "Add a photo",
      href: "/passport?section=identity&edit=photo",
      why: "A clear photo of your face lets site teams and clients know it is you.",
    });
  });

  it("never labels an incomplete item as added", () => {
    const empty = calculatePassportStrength({
      identityVerified: false,
      employmentVerified: false,
      skillCount: 0,
      publicCredentialCount: 0,
      projectCount: 0,
      recommendationCount: 0,
      hasName: false,
    });
    for (const item of empty.components) {
      if (!item.complete) assert.notEqual(item.status, "present", item.id);
      // Every gap carries the edit that closes it; a finished item carries none.
      assert.equal(Boolean(item.action), !item.complete, item.id);
    }
    const identity = empty.components.find((item) => item.id === "identity")!;
    assert.equal(identity.detail, "Name and photo missing");
    assert.equal(identity.action?.href, "/passport?section=identity&edit=about");
  });

  it("leaves education and references out of the reading", () => {
    const strength = calculatePassportStrength({ ...AUDITED, hasPhoto: true, educationCount: 0, recommendationCount: 0 });
    const progress = passportProgress(strength);
    assert.equal(progress.complete, true);
    assert.equal(progress.percent, 100);
    assert.equal(progress.next, null);
    assert.equal(strength.components.find((item) => item.id === "education")?.detail, "Optional");
    assert.equal(strength.components.find((item) => item.id === "references")?.detail, "Optional");
  });
});

describe("employment wording", () => {
  const base = { ...AUDITED, hasPhoto: true };
  const detail = (input: Partial<Parameters<typeof calculatePassportStrength>[0]>) =>
    calculatePassportStrength({ ...base, ...input }).components.find((item) => item.id === "employment")!;

  it("calls the operator flag a check, never an employer confirmation", () => {
    assert.equal(detail({ employmentVerified: true }).detail, "2 roles · employment check complete");
    assert.equal(detail({ employmentVerified: true, experienceCount: 0 }).detail, "Employment check complete");
    assert.ok(!/employer/i.test(detail({ employmentVerified: true }).detail));
  });

  it("keeps employer confirmed for roles an organisation confirmed", () => {
    const confirmed = detail({ employerConfirmedCount: 1 });
    assert.equal(confirmed.detail, "2 roles · 1 employer confirmed");
    assert.equal(confirmed.status, "verified");
    assert.equal(detail({}).detail, "2 roles");
    assert.equal(detail({}).status, "present");
    // A count larger than the roles read is clamped, not invented.
    assert.equal(detail({ employerConfirmedCount: 9, experienceCount: 1 }).detail, "1 role · 1 employer confirmed");
  });
});

describe("skill, credential and project checks", () => {
  const base = { ...AUDITED, hasPhoto: true };
  const CHECKED_SECTIONS = ["skills", "credentials", "projects"];
  const section = (input: Partial<Parameters<typeof calculatePassportStrength>[0]>, id: string) =>
    calculatePassportStrength({ ...base, ...input }).components.find((item) => item.id === id)!;

  it("marks a listed section verified when a check is on record", () => {
    const checks = { verifiedSkillCount: 1, verifiedCredentialCount: 1, verifiedProjectCount: 1 };
    for (const id of CHECKED_SECTIONS) {
      assert.equal(section(checks, id).status, "verified", id);
      assert.equal(section(checks, id).complete, true, id);
    }
    // A check changes the label, not the progress reading.
    assert.deepEqual(passportProgress(calculatePassportStrength({ ...base, ...checks })), passportProgress(calculatePassportStrength(base)));
  });

  it("keeps a section added when the caller passes no checks", () => {
    for (const id of CHECKED_SECTIONS) assert.equal(section({}, id).status, "present", id);
  });

  it("does not mark a section verified when no rows are listed", () => {
    const none = {
      skillCount: 0,
      publicCredentialCount: 0,
      projectCount: 0,
      verifiedSkillCount: 2,
      verifiedCredentialCount: 1,
      verifiedProjectCount: 3,
    };
    for (const id of CHECKED_SECTIONS) {
      assert.equal(section(none, id).status, "not_provided", id);
      assert.equal(section(none, id).complete, false, id);
    }
  });

  it("counts the trade check for skills without calling an empty list complete", () => {
    const skills = section({ skillCount: 0, tradeVerified: true }, "skills");
    assert.equal(skills.status, "verified");
    assert.equal(skills.complete, false);
    assert.equal(skills.detail, "Missing");
    assert.ok(skills.action);
  });
});

describe("initialsFromName", () => {
  it("uses the first and last name, or two letters of a single name", () => {
    assert.equal(initialsFromName("Asha Devi Rao"), "AR");
    assert.equal(initialsFromName("  aditi  "), "AD");
    assert.equal(initialsFromName("   "), "?");
  });

  it("keeps letters whole when one takes two code units", () => {
    // Mathematical bold "Asha Rao", as typed with a fancy-text keyboard.
    assert.equal(initialsFromName("\u{1d400}\u{1d42c}\u{1d421}\u{1d41a} \u{1d411}\u{1d41a}\u{1d428}"), "\u{1d400}\u{1d411}");
  });
});

describe("titleInitials", () => {
  it("uses the first two words and splits on punctuation", () => {
    assert.equal(titleInitials("Demonstration contractor 35 \u2014 Pune"), "DC");
    assert.equal(titleInitials("L&T Interiors"), "LT");
    assert.equal(titleInitials("Vertex"), "VE");
  });

  it("does not cut a name in an Indian script at its vowel signs", () => {
    // "Nirman Company" in Hindi: one letter from each word, not two from the first.
    assert.equal(titleInitials("\u0928\u093f\u0930\u094d\u092e\u093e\u0923 \u0915\u0902\u092a\u0928\u0940"), "\u0928\u0915");
    // A single word keeps its first letter with its vowel sign.
    assert.equal(titleInitials("\u0928\u093f\u0930\u094d\u092e\u093e\u0923"), "\u0928\u093f");
    // Kannada, two words.
    assert.equal(titleInitials("\u0ca8\u0cbf\u0cb0\u0ccd\u0cae\u0cbe\u0ca3 \u0c95\u0cbe\u0cb0\u0ccd\u0caf"), "\u0ca8\u0c95");
  });

  it("does not cut a word at a joiner", () => {
    // A Marathi spelling with a zero-width joiner inside the first word.
    assert.equal(titleInitials("\u0938\u0930\u094d\u200d\u092f\u093e \u0915\u0932\u093e"), "\u0938\u0915");
  });

  it("is empty when there is nothing to abbreviate", () => {
    assert.equal(titleInitials(""), "");
    assert.equal(titleInitials(" \u2014 & "), "");
  });
});
