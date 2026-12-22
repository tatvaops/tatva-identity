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
  stemWord,
  tokenMatches,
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

  it("finds a city inside a site address, by its current name, and keeps Navi Mumbai apart", () => {
    assert.equal(samePlace("Pune", "Skyline Towers, Pune, Maharashtra"), true);
    assert.equal(samePlace("Hinjewadi, Pune", "Pune"), true);
    assert.equal(samePlace("Bangalore", "Whitefield, Bengaluru"), true);
    assert.equal(samePlace("Mumbai", "Vashi, Navi Mumbai"), false);
    assert.equal(samePlace("Navi Mumbai", "Mumbai"), false);
    assert.equal(samePlace("Navi Mumbai", "Sector 15, Navi Mumbai"), true);
    assert.equal(samePlace("Pune", "Pune Station Road"), true);
    assert.equal(samePlace("Puneri", "Pune"), false);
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

describe("trade stems", () => {
  it("gives a trade and its work the same stem", () => {
    assert.equal(stemWord("Carpenter"), stemWord("carpentry"));
    assert.equal(stemWord("electrician"), stemWord("electrical"));
    assert.equal(stemWord("plumber"), stemWord("plumbing"));
    assert.equal(stemWord("tiler"), stemWord("tiling"));
    assert.equal(stemWord("tilers"), "tile");
    assert.equal(stemWord("tiles"), "tile");
    assert.equal(stemWord("welder"), stemWord("welding"));
    assert.equal(stemWord("mason"), stemWord("masonry"));
    assert.equal(stemWord("fabricator"), stemWord("fabrication"));
    assert.equal(stemWord("bender"), stemWord("bending"));
    assert.equal(stemWord("fitter"), stemWord("fittings"));
    assert.equal(stemWord("fixer"), stemWord("fixing"));
  });

  it("keeps words whose ending is not a trade ending", () => {
    assert.equal(stemWord("plaster"), "plaster");
    assert.equal(stemWord("plasterer"), "plaster");
    assert.equal(stemWord("plastering"), "plaster");
    assert.equal(stemWord("plasters"), "plaster");
    assert.notEqual(stemWord("plaster"), stemWord("plastic"));
    assert.equal(stemWord("glass"), "glass");
    assert.equal(stemWord("floor"), "floor");
    assert.equal(stemWord("iron"), "iron");
    assert.equal(stemWord("mep"), "mep");
  });

  it("matches labels across a trade and its work", () => {
    assert.equal(labelsOverlap("Carpenter", "Carpentry"), true);
    assert.equal(labelsOverlap("Electrician", "Electrical works"), true);
    assert.equal(labelsOverlap("Plumber", "Plumbing & sanitary"), true);
    assert.equal(labelsOverlap("Tiler", "Floor tiling"), true);
    assert.equal(labelsOverlap("Bar bender", "Bar bending"), true);
    assert.equal(labelsOverlap("Site supervisor", "Site supervision"), true);
  });

  it("does not stretch a stem to a different trade", () => {
    assert.equal(labelsOverlap("Electrician", "Electronics"), false);
    assert.equal(labelsOverlap("Plaster", "Plastic moulding"), false);
    assert.equal(labelsOverlap("Carpenter", "Car painter"), false);
    assert.equal(labelsOverlap("Painter", "Plumber"), false);
    assert.equal(labelsOverlap("Engineers", "Site engineer"), false);
  });

  it("never counts a broad word alone", () => {
    assert.equal(labelsOverlap("Contractor", "Contract site engineer"), false);
    assert.equal(labelsOverlap("Helper", "Electrical helper"), false);
    assert.equal(labelsOverlap("Labour contractor", "Labour supply"), false);
    assert.equal(labelsOverlap("Site engineer", "Site supervisor"), false);
    assert.equal(labelsOverlap("Manager", "Project manager"), false);
    assert.equal(labelsOverlap("Civil engineer", "Structural engineer"), false);
    assert.equal(labelsOverlap("Painter", "Painting"), true);
  });

  it("matches the same trade word for word", () => {
    assert.equal(tokenMatches("carpenter", "carpentry"), true);
    assert.equal(tokenMatches("autocad", "autocad"), true);
    assert.equal(tokenMatches("supervisor", "supervision"), true);
    assert.equal(tokenMatches("tile", "tiling"), true);
    assert.equal(tokenMatches("weld", "wood"), false);
  });
});
