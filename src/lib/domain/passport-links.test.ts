import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PASSPORT_EDITOR_SECTION, PASSPORT_EDITORS, passportEditHref, passportItemHref } from "./passport-links";
import { calculatePassportStrength } from "./passport-strength";
import { isPassportWorkspaceSection } from "./passport-workspace";
import { profileCompleteness } from "./profile-completeness";

describe("passport links", () => {
  it("puts every edit window in a section the workspace has", () => {
    for (const editor of PASSPORT_EDITORS) {
      assert.ok(isPassportWorkspaceSection(PASSPORT_EDITOR_SECTION[editor]), editor);
      assert.equal(passportEditHref(editor), `/passport?section=${PASSPORT_EDITOR_SECTION[editor]}&edit=${editor}`);
    }
  });

  it("sends a missing item to its edit window and a finished one to its list", () => {
    assert.equal(passportItemHref({ id: "skills" }), "/passport?section=skills&edit=skill");
    assert.equal(passportItemHref({ id: "skills", complete: true }), "/passport?section=skills");
    assert.equal(passportItemHref({ id: "location" }), "/passport?section=availability&edit=availability");
    assert.equal(passportItemHref({ id: "unknown" }), "/passport");
  });

  it("knows every passport-strength item", () => {
    const { components } = calculatePassportStrength({
      identityVerified: false,
      employmentVerified: false,
      skillCount: 0,
      publicCredentialCount: 0,
      projectCount: 0,
      recommendationCount: 0,
    });
    for (const item of components) assert.notEqual(passportItemHref(item), "/passport", item.id);
  });

  it("opens the window that can fill each profile checklist item", () => {
    const { items } = profileCompleteness({
      profile: { avatarPath: null, headline: null, about: null, city: null, languages: [], coverPath: null },
      skillCount: 0,
      experienceCount: 0,
      projectCount: 0,
      credentialCount: 0,
      recommendationCount: 0,
      educationCount: 0,
    } as unknown as Parameters<typeof profileCompleteness>[0]);
    const editor = Object.fromEntries(items.map((item) => [item.id, new URL(item.href, "https://x.test").searchParams.get("edit")]));
    assert.deepEqual(editor, {
      photo: "photo",
      headline: "about",
      about: "about",
      location: "availability",
      skills: "skill",
      experience: "experience",
      projects: "project",
      credentials: "certification",
      references: null,
      education: "education",
      languages: "about",
      cover: "photo",
    });
  });
});
