import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compareOpening,
  labelsOverlap,
  openingComparisonCopy,
  orderBySharedLabels,
  pageSkillOverlapSummary,
  samePlace,
  sharedLabels,
} from "@/lib/domain/opening-fit";

describe("opening fit", () => {
  it("matches the same skill regardless of case or punctuation", () => {
    assert.equal(labelsOverlap("Auto-CAD", "auto cad"), true);
    assert.equal(labelsOverlap("Interior design", "interior designer"), true);
    assert.equal(labelsOverlap("Civil", "Civil engineer"), true);
    assert.equal(labelsOverlap("HVAC", "HVAC engineer"), true);
  });

  it("does not treat a shared generic word as the same skill", () => {
    assert.equal(labelsOverlap("Site engineer", "Site supervisor"), false);
    assert.equal(labelsOverlap("Project manager", "Site manager"), false);
    assert.equal(labelsOverlap("Manager", "Project manager"), false);
    assert.equal(labelsOverlap("Civil engineer", "Structural engineer"), false);
  });

  it("keeps listing spelling and skips labels that do not overlap", () => {
    assert.deepEqual(sharedLabels(["Interior design", "Carpentry"], ["Interior designer", "MEP", "Carpentry"]), [
      "Interior designer",
      "Carpentry",
    ]);
  });

  it("matches a city only on the whole place name", () => {
    assert.equal(samePlace("Bengaluru", "bengaluru"), true);
    assert.equal(samePlace("Bengaluru", "Whitefield, Bengaluru"), true);
    assert.equal(samePlace("Pune", "Punesomething"), false);
    assert.equal(samePlace("Mumbai", "Pune"), false);
    assert.equal(samePlace(null, "Pune"), false);
  });

  it("describes overlap without a score", () => {
    const comparison = compareOpening({
      signedIn: true,
      hasProfile: true,
      skillsKnown: true,
      viewerSkills: ["Carpentry", "Site supervision"],
      viewerCity: "Bengaluru",
      listingLabels: ["Carpentry", "MEP"],
      listingPlace: "Bengaluru",
    });
    const copy = openingComparisonCopy(comparison, "role");
    assert.deepEqual(comparison.sharedLabels, ["Carpentry"]);
    assert.equal(comparison.sameCity, true);
    assert.match(copy.sentences[0] ?? "", /Carpentry/);
    assert.match(copy.sentences[1] ?? "", /city matches/);
    assert.equal(copy.sentences.join(" ").includes("%"), false);
    assert.equal(copy.action, null);
  });

  it("asks for skills when the passport has none and the role lists some", () => {
    const copy = openingComparisonCopy(
      compareOpening({
        signedIn: true,
        hasProfile: true,
        skillsKnown: true,
        viewerSkills: [],
        viewerCity: null,
        listingLabels: ["Carpentry"],
        listingPlace: null,
      }),
      "role",
    );
    assert.equal(copy.action?.href, "/passport?section=skills");
  });

  it("stays quiet for a signed-out visitor", () => {
    const copy = openingComparisonCopy(
      compareOpening({
        signedIn: false,
        hasProfile: false,
        skillsKnown: true,
        viewerSkills: ["Carpentry"],
        viewerCity: "Pune",
        listingLabels: ["Carpentry"],
        listingPlace: "Pune",
      }),
      "gig",
    );
    assert.deepEqual(copy.sentences, []);
  });

  it("does not claim a miss when skills failed to load", () => {
    const copy = openingComparisonCopy(
      compareOpening({
        signedIn: true,
        hasProfile: true,
        skillsKnown: false,
        viewerSkills: [],
        viewerCity: "Pune",
        listingLabels: ["Carpentry"],
        listingPlace: "Pune",
      }),
      "role",
    );
    assert.match(copy.sentences[0] ?? "", /could not be loaded/);
    assert.equal(copy.sentences.some((line) => line.includes("None of the skills")), false);
  });

  it("counts only this page and orders related roles by shared labels", () => {
    assert.equal(pageSkillOverlapSummary([2, 0, 1], "role"), "2 roles on this page name a skill from your passport.");
    assert.equal(pageSkillOverlapSummary([0, 0], "gig"), "None of the gigs on this page name a skill from your passport.");
    const ordered = orderBySharedLabels(
      [
        { id: "a", skills: ["MEP"] },
        { id: "b", skills: ["Carpentry"] },
        { id: "c", skills: ["Civil"] },
      ],
      ["Carpentry", "Civil"],
      (row) => row.skills,
    );
    assert.deepEqual(
      ordered.items.map((row) => row.id),
      ["b", "c", "a"],
    );
    assert.equal(ordered.anyShared, true);
  });
});
