import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { passportNextActions, passportNextSteps } from "./passport-next";

describe("passport next steps", () => {
  it("links only incomplete parts to the editor that holds them", () => {
    const steps = passportNextSteps([
      { id: "skills", label: "Skills", complete: false, detail: "Not provided" },
      { id: "headline", label: "Headline", complete: true, detail: "Present" },
      { id: "unknown", label: "Other", complete: false, detail: "Missing" },
    ]);
    assert.deepEqual(
      steps.map((step) => step.href),
      ["/passport?section=skills", "/passport"],
    );
  });

  it("starts a blank passport with the identity edit", () => {
    const actions = passportNextActions({
      profile: { fullName: "New professional", avatarPath: null, headline: null, city: null },
      skillCount: 0,
      projectCount: 0,
      experienceCount: 0,
      credentialCount: 0,
      educationCount: 0,
    });
    assert.equal(actions[0]?.href, "/passport?section=identity");
    assert.equal(actions.length, 4);
  });
});
