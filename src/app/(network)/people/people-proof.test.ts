import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  directoryCountLine,
  distinctTrade,
  experienceLabel,
  hasProof,
  PEOPLE_PROOF_CARDS_FEATURE,
  proofLine,
  skillChips,
  summarisePeopleProof,
  type PersonProof,
} from "./people-proof";

const LIVE = "3f2c1d9e-7a4b-4c1d-9e2f-5b6a7c8d9e0f";
const LIVE_2 = "7b1e2a3c-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const DEMO = "a0000000-0000-4000-8000-000000000001";
const LIVE_PROJECT = "11111111-2222-4333-8444-555555555555";
const LIVE_PROJECT_2 = "66666666-7777-4888-9999-aaaaaaaaaaaa";
const DEMO_PROJECT = "c0000000-0000-4000-8000-000000000001";

const NONE: PersonProof = { skills: [], projects: 0, checkedProjects: 0, credentials: 0, checkedCredentials: 0 };

describe("summarisePeopleProof", () => {
  it("gives every asked-about person an entry, even with nothing on record", () => {
    const proof = summarisePeopleProof([LIVE, LIVE_2], {});
    assert.deepEqual(proof[LIVE], NONE);
    assert.deepEqual(proof[LIVE_2], NONE);
    assert.equal(Object.keys(proof).length, 2);
  });

  it("counts skills once per name, checked ones first, then A to Z", () => {
    const proof = summarisePeopleProof([LIVE], {
      skills: [
        { profile_id: LIVE, verification_level: "self_declared", skills: { name: "Site supervision" } },
        { profile_id: LIVE, verification_level: "employer_verified", skills: { name: "Bar bending schedule" } },
        { profile_id: LIVE, verification_level: "community_endorsed", skills: [{ name: "AutoCAD" }] },
        { profile_id: LIVE, verification_level: "tatva_verified", skills: { name: "site supervision" } },
        { profile_id: LIVE, verification_level: "certification_verified", skills: { name: "  " } },
      ],
    });
    assert.deepEqual(proof[LIVE].skills, [
      { name: "Bar bending schedule", checked: true },
      { name: "Site supervision", checked: true },
      { name: "AutoCAD", checked: false },
    ]);
  });

  it("never marks anything of a demonstration person as checked", () => {
    const proof = summarisePeopleProof([DEMO], {
      skills: [{ profile_id: DEMO, verification_level: "employer_verified", skills: { name: "Space planning" } }],
      credentials: [{ profile_id: DEMO, verification_state: "verified" }],
      projects: [{ profile_id: DEMO, project_id: LIVE_PROJECT, network_projects: { id: LIVE_PROJECT, verified: true } }],
    });
    assert.deepEqual(proof[DEMO], {
      skills: [{ name: "Space planning", checked: false }],
      projects: 1,
      checkedProjects: 0,
      credentials: 1,
      checkedCredentials: 0,
    });
  });

  it("counts credentials still held, and only verified ones as checked", () => {
    const proof = summarisePeopleProof([LIVE], {
      credentials: [
        { profile_id: LIVE, verification_state: "verified" },
        { profile_id: LIVE, verification_state: "pending" },
        { profile_id: LIVE, verification_state: "self_declared" },
        { profile_id: LIVE, verification_state: "revoked" },
        { profile_id: LIVE, verification_state: "expired" },
      ],
    });
    assert.equal(proof[LIVE].credentials, 3);
    assert.equal(proof[LIVE].checkedCredentials, 1);
  });

  it("counts each visible project once and checks only a live verified project", () => {
    const proof = summarisePeopleProof([LIVE], {
      projects: [
        { profile_id: LIVE, project_id: LIVE_PROJECT, network_projects: { id: LIVE_PROJECT, verified: true } },
        { profile_id: LIVE, project_id: LIVE_PROJECT, network_projects: { id: LIVE_PROJECT, verified: false } },
        { profile_id: LIVE, project_id: LIVE_PROJECT_2, network_projects: [{ id: LIVE_PROJECT_2, verified: false }] },
        { profile_id: LIVE, project_id: DEMO_PROJECT, network_projects: { id: DEMO_PROJECT, verified: true } },
        // The project did not come back (not visible): not counted.
        { profile_id: LIVE, project_id: "99999999-8888-4777-8666-555555555555", network_projects: null },
      ],
    });
    assert.equal(proof[LIVE].projects, 3);
    assert.equal(proof[LIVE].checkedProjects, 1);
  });

  it("ignores rows for other people and rows of an unknown shape", () => {
    const proof = summarisePeopleProof([LIVE], {
      skills: [
        null,
        "AutoCAD",
        { profile_id: LIVE_2, verification_level: "employer_verified", skills: { name: "Revit" } },
        { verification_level: "employer_verified", skills: { name: "Revit" } },
        { profile_id: LIVE, verification_level: "employer_verified", skills: null },
      ],
      credentials: [{ profile_id: LIVE_2, verification_state: "verified" }, 42],
      projects: [{ profile_id: LIVE, network_projects: { verified: true } }],
    });
    assert.deepEqual(proof[LIVE], NONE);
    assert.equal(proof[LIVE_2], undefined);
  });
});

describe("hasProof", () => {
  it("is true only when something is on record", () => {
    assert.equal(hasProof(undefined), false);
    assert.equal(hasProof(null), false);
    assert.equal(hasProof(NONE), false);
    assert.equal(hasProof({ ...NONE, projects: 1 }), true);
    assert.equal(hasProof({ ...NONE, credentials: 1 }), true);
    assert.equal(hasProof({ ...NONE, skills: [{ name: "Revit", checked: false }] }), true);
  });
});

describe("proofLine", () => {
  it("prints counts with the right noun and says nothing for zero", () => {
    assert.deepEqual(proofLine({ proof: { ...NONE, projects: 1, credentials: 2 }, showsChecks: true }), [
      "1 project",
      "2 credentials",
    ]);
    assert.deepEqual(proofLine({ proof: NONE, showsChecks: true }), []);
    assert.deepEqual(proofLine({ showsChecks: true }), []);
    assert.deepEqual(proofLine({ proof: null, photos: { count: 0, checked: 0 }, showsChecks: true }), []);
  });

  it("names verified items only for a record that may show checks", () => {
    const proof: PersonProof = { ...NONE, projects: 3, checkedProjects: 1, credentials: 1, checkedCredentials: 1 };
    assert.deepEqual(proofLine({ proof, showsChecks: true }), ["3 projects, 1 verified", "1 verified credential"]);
    assert.deepEqual(proofLine({ proof, showsChecks: false }), ["3 projects", "1 credential"]);
  });

  it("leads with site photos and caps checked at the total", () => {
    assert.deepEqual(
      proofLine({ proof: { ...NONE, projects: 2 }, photos: { count: 12, checked: 2 }, showsChecks: true }),
      ["12 site photos, 2 verified", "2 projects"],
    );
    assert.deepEqual(proofLine({ photos: { count: 2, checked: 5 }, showsChecks: true }), ["2 verified site photos"]);
    assert.deepEqual(proofLine({ photos: { count: 1, checked: Number.NaN }, showsChecks: true }), ["1 site photo"]);
  });

  it("groups large counts the Indian way", () => {
    assert.deepEqual(proofLine({ photos: { count: 120000, checked: 0 }, showsChecks: true }), ["1,20,000 site photos"]);
  });
});

describe("skillChips", () => {
  const skills = [
    { name: "Bar bending schedule", checked: true },
    { name: "Site supervision", checked: false },
    { name: "AutoCAD", checked: false },
    { name: "Revit", checked: false },
  ];

  it("shows the first few and counts the rest", () => {
    assert.deepEqual(skillChips(skills, 3), { shown: skills.slice(0, 3), more: 1 });
    assert.deepEqual(skillChips(skills, 10), { shown: skills, more: 0 });
    assert.deepEqual(skillChips(undefined, 3), { shown: [], more: 0 });
    assert.deepEqual(skillChips(skills, -1), { shown: [], more: 4 });
  });

  it("leaves out a skill that repeats the trade", () => {
    assert.deepEqual(skillChips(skills, 3, { exclude: "site SUPERVISION " }), {
      shown: [skills[0], skills[2], skills[3]],
      more: 0,
    });
    assert.deepEqual(skillChips(skills, 2, { exclude: "  " }).more, 2);
  });
});

describe("distinctTrade", () => {
  it("keeps the trade only when the headline does not already say it", () => {
    assert.equal(distinctTrade("Interiors director — villas and premium apartments", "Interiors director"), null);
    assert.equal(distinctTrade("Villas and premium apartments", "Interiors director"), "Interiors director");
    assert.equal(distinctTrade("STRUCTURAL WELDER for plants", "Structural welder"), null);
  });

  it("gives no chip when the trade is the subtitle or missing", () => {
    assert.equal(distinctTrade(null, "Electrician"), null);
    assert.equal(distinctTrade("  ", "Electrician"), null);
    assert.equal(distinctTrade("Site lead", null), null);
    assert.equal(distinctTrade("Site lead", "  "), null);
  });
});

describe("experienceLabel", () => {
  it("prints whole years and nothing for less than one", () => {
    assert.equal(experienceLabel(14), "14 yrs experience");
    assert.equal(experienceLabel(1), "1 yr experience");
    assert.equal(experienceLabel(6.8), "6 yrs experience");
    assert.equal(experienceLabel(0), null);
    assert.equal(experienceLabel(0.5), null);
    assert.equal(experienceLabel(-3), null);
    assert.equal(experienceLabel(null), null);
    assert.equal(experienceLabel(undefined), null);
    assert.equal(experienceLabel(Number.POSITIVE_INFINITY), null);
  });
});

describe("directoryCountLine", () => {
  it("prints the live count, and no Demo share unless the listed count is the directory's total", () => {
    assert.equal(directoryCountLine({ live: 12, listed: 20, filtered: false }), "12 published passports.");
    assert.equal(directoryCountLine({ live: 1, listed: 9, filtered: false }), "1 published passport.");
    assert.equal(directoryCountLine({ live: 123456, filtered: false }), "1,23,456 published passports.");
  });

  it("names the Demo passports listed beside the live ones, so it agrees with the result count", () => {
    assert.equal(
      directoryCountLine({ live: 2, listed: 9, listedIsTotal: true, filtered: false }),
      "2 published passports, plus 7 Demo passports.",
    );
    assert.equal(
      directoryCountLine({ live: 1, listed: 2, listedIsTotal: true, filtered: false }),
      "1 published passport, plus 1 Demo passport.",
    );
    // Every listed passport is live, or the total lags the live count: the live count alone.
    assert.equal(directoryCountLine({ live: 9, listed: 9, listedIsTotal: true, filtered: false }), "9 published passports.");
    assert.equal(directoryCountLine({ live: 9, listed: 7, listedIsTotal: true, filtered: false }), "9 published passports.");
  });

  it("says sample passports, with no number, when only demonstration ones are listed", () => {
    assert.equal(directoryCountLine({ live: 0, listed: 8, filtered: false }), "Sample passports while the network opens.");
    assert.equal(
      directoryCountLine({ live: 0, listed: 8, listedIsTotal: true, filtered: false }),
      "Sample passports while the network opens.",
    );
  });

  it("says nothing when the count is unknown, nothing is listed or the list is filtered", () => {
    assert.equal(directoryCountLine({ live: null, listed: 8, filtered: false }), null);
    assert.equal(directoryCountLine({ live: undefined, listed: 8, filtered: false }), null);
    assert.equal(directoryCountLine({ live: 0, listed: 0, filtered: false }), null);
    assert.equal(directoryCountLine({ live: 0, filtered: false }), null);
    assert.equal(directoryCountLine({ live: 12, listed: 20, filtered: true }), null);
    assert.equal(directoryCountLine({ live: 12, listed: 20, listedIsTotal: true, filtered: true }), null);
  });
});

describe("switch key", () => {
  it("matches the registered discovery feature", () => {
    assert.equal(PEOPLE_PROOF_CARDS_FEATURE, "discovery-people-proof-cards");
    assert.ok(PEOPLE_PROOF_CARDS_FEATURE.startsWith("discovery-"));
  });
});
