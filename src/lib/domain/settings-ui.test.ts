import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assessHandle, sanitizeHandleInput } from "@/lib/domain/settings-ui-handle";
import { SETTINGS_FEATURES } from "@/lib/features/registry/settings";
import {
  ONBOARDING_DRAFT_TTL_MS,
  draftFieldsEqual,
  parseOnboardingDraft,
  serializeOnboardingDraft,
  type OnboardingDraftFields,
} from "@/lib/domain/onboarding-ui-draft";
import { availabilityIsOpen, previewChecklist, previewProgress } from "@/lib/domain/onboarding-ui-preview";
import { applyOtpChange, applyOtpInput, backspaceOtp, isCompleteOtp, toSlots } from "@/features/auth/otp-boxes-logic";

const FIELDS: OnboardingDraftFields = {
  fullName: "Aditi Sharma",
  accountKind: "individual",
  occupationMode: "blue_collar",
  professionalTitle: "",
  specialisation: "Joinery",
  handle: "aditi-sharma",
  headline: "",
  skill: "AutoCAD",
  service: "",
  city: "Pune",
  state: "",
  languages: "",
  role: "",
  organisation: "",
  isCurrent: true,
  projectName: "",
  evidenceNote: "",
  availability: "open_to_gigs",
};

describe("settings handle checks", () => {
  it("keeps hyphens while typing and strips symbols", () => {
    assert.equal(sanitizeHandleInput("@Ananya "), "ananya-");
    assert.equal(sanitizeHandleInput("ananya-"), "ananya-");
    assert.equal(sanitizeHandleInput("A.B__c"), "a-b-c");
  });

  it("reports the current handle without offering a save", () => {
    const result = assessHandle("ananya", "ananya");
    assert.equal(result.tone, "neutral");
    assert.equal(result.canSave, false);
  });

  it("explains format problems inline", () => {
    assert.match(assessHandle("ab", "x").message, /1 more character\b/);
    assert.match(assessHandle("ananya-", "x").message, /End with a letter/);
    assert.equal(assessHandle("settings", "x").canSave, false);
    assert.equal(assessHandle("u-abc", "x").canSave, false);
    assert.equal(assessHandle("", "x").tone, "error");
  });

  it("accepts a valid new handle but never claims it is free", () => {
    const result = assessHandle("Ananya Rao", "ananya");
    assert.equal(result.handle, "ananya-rao");
    assert.equal(result.canSave, true);
    assert.match(result.message, /when you save/);
  });
});

describe("settings feature registry", () => {
  it("registers eleven unique settings- keys", () => {
    const keys = SETTINGS_FEATURES.map((feature) => feature.key);
    assert.equal(keys.length, 11);
    assert.equal(new Set(keys).size, keys.length);
    for (const feature of SETTINGS_FEATURES) {
      assert.match(feature.key, /^settings-[a-z0-9-]+$/);
      assert.equal(feature.area, "settings");
      assert.ok(feature.surface.startsWith("/"));
    }
  });
});

describe("onboarding draft", () => {
  it("round-trips a draft", () => {
    const raw = serializeOnboardingDraft(FIELDS, 1000);
    const parsed = parseOnboardingDraft(raw, 2000);
    assert.ok(parsed);
    assert.equal(parsed.savedAt, 1000);
    assert.ok(draftFieldsEqual(parsed.fields, FIELDS));
  });

  it("rejects malformed, foreign and expired drafts", () => {
    assert.equal(parseOnboardingDraft("{not json"), null);
    assert.equal(parseOnboardingDraft(JSON.stringify({ v: 99, savedAt: 1, fields: FIELDS })), null);
    assert.equal(
      parseOnboardingDraft(serializeOnboardingDraft({ ...FIELDS, accountKind: "robot" as never }, 1)),
      null,
    );
    const raw = serializeOnboardingDraft(FIELDS, 0);
    assert.equal(parseOnboardingDraft(raw, ONBOARDING_DRAFT_TTL_MS + 1), null);
    assert.ok(parseOnboardingDraft(raw));
  });
});

describe("onboarding preview", () => {
  it("counts only what was entered", () => {
    const items = previewChecklist({ ...FIELDS, photoSaved: false });
    const progress = previewProgress(items);
    assert.equal(progress.total, 9);
    // name, handle, city, specialisation, skill
    assert.equal(progress.done, 5);
  });
});

describe("otp boxes", () => {
  it("advances one box per digit", () => {
    assert.deepEqual(applyOtpInput("", 0, "4"), { value: "4", focus: 1 });
    assert.deepEqual(applyOtpInput("4", 1, "x"), { value: "4", focus: 1 });
  });

  it("fills every box from a pasted or autofilled code", () => {
    assert.deepEqual(applyOtpInput("12", 2, "Your IDENTITI code is 654 321"), { value: "654321", focus: 5 });
    assert.equal(isCompleteOtp(applyOtpInput("", 3, "123456").value), true);
  });

  it("spreads a partial paste from the focused box", () => {
    assert.deepEqual(applyOtpInput("1", 1, "23"), { value: "123", focus: 3 });
  });

  it("clears in place and steps back on backspace", () => {
    assert.deepEqual(backspaceOtp("123456", 2), { value: "12 456", focus: 2 });
    assert.deepEqual(backspaceOtp("12 456", 2), { value: "1  456", focus: 1 });
    assert.deepEqual(toSlots("1  4"), ["1", " ", " ", "4", " ", " "]);
    assert.equal(isCompleteOtp("12 456"), false);
  });

  it("takes a full autofilled code even when the box already holds one of its digits", () => {
    assert.deepEqual(applyOtpChange("1", 0, "421356"), { value: "421356", focus: 5 });
    assert.deepEqual(applyOtpChange("123456", 5, "123456"), { value: "123456", focus: 5 });
  });

  it("clears a filled box when the keyboard empties it without a Backspace keydown", () => {
    assert.deepEqual(applyOtpChange("123", 2, ""), { value: "12", focus: 2 });
    assert.deepEqual(applyOtpChange("12", 3, ""), { value: "12", focus: 3 });
  });

  it("replaces the digit in a box with the one just typed", () => {
    assert.deepEqual(applyOtpChange("15", 1, "57"), { value: "17", focus: 2 });
    assert.deepEqual(applyOtpChange("15", 1, "55", "5"), { value: "15", focus: 2 });
    assert.deepEqual(applyOtpChange("15", 1, "5x", "x"), { value: "15", focus: 1 });
  });
});

describe("preview availability", () => {
  it("is open only for statuses that take work", () => {
    for (const status of ["open_to_opportunities", "open_to_jobs", "open_to_gigs", "available_immediately"]) {
      assert.equal(availabilityIsOpen(status), true);
    }
    for (const status of ["not_looking", "engaged", "on_leave", "", undefined]) {
      assert.equal(availabilityIsOpen(status), false);
    }
  });
});
