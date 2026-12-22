import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { labelsOverlap } from "@/lib/domain/opening-fit";
import {
  forYouEmptyLine,
  forYouNudgeLinks,
  forYouShowsEmptyLine,
  gigMatchTarget,
  headlineSegments,
  jobMatchTarget,
  matchLabelsOverlap,
  matchMemberFrom,
  openingMatchReadiness,
  rankOpenings,
  scoreOpening,
  splitStatedLabels,
  type MatchProfile,
  type OpeningMatchMember,
} from "@/lib/domain/opening-match";
import type { EmploymentType } from "@/lib/types/identity";

function member(overrides: Partial<OpeningMatchMember> = {}): OpeningMatchMember {
  return {
    skills: [],
    preferredRoles: [],
    professionalTitle: null,
    headline: null,
    city: null,
    locality: null,
    preferredPlaces: [],
    occupationMode: null,
    availabilityStatus: null,
    ...overrides,
  };
}

function job(overrides: { title?: string; skills?: string[]; city?: string | null; employmentType?: EmploymentType } = {}) {
  return jobMatchTarget({
    title: overrides.title ?? "Opening",
    skills: overrides.skills ?? [],
    city: overrides.city ?? null,
    employmentType: overrides.employmentType ?? "contract",
  });
}

function gig(overrides: { title?: string; trade?: string | null; siteName?: string | null } = {}) {
  return gigMatchTarget({
    title: overrides.title ?? "Opening",
    trade: overrides.trade ?? null,
    siteName: overrides.siteName ?? null,
  });
}

function texts(result: { reasons: { text: string }[] }): string[] {
  return result.reasons.map((reason) => reason.text);
}

describe("opening match: skills", () => {
  it("names the member's skill when the job lists it", () => {
    const result = scoreOpening(
      member({ skills: ["Carpentry"] }),
      job({ title: "Modular kitchen installer", skills: ["Carpentry", "Polishing"], city: "Pune" }),
    );
    assert.equal(result.score > 0, true);
    assert.deepEqual(result.reasons, [{ kind: "skill", text: "Uses your skill: Carpentry" }]);
  });

  it("matches a skill named in the job title", () => {
    const result = scoreOpening(member({ skills: ["AutoCAD"] }), job({ title: "AutoCAD draughtsman" }));
    assert.deepEqual(texts(result), ["Uses your skill: AutoCAD"]);
  });

  it("matches a gig's trade, and adds the city and the work the member prefers", () => {
    const result = scoreOpening(
      member({ skills: ["Bar bending"], city: "Pune", availabilityStatus: "open_to_gigs" }),
      gig({ title: "Steel fixers needed", trade: "Bar bending", siteName: "Skyline Towers, Pune" }),
    );
    assert.deepEqual(texts(result), ["Uses your skill: Bar bending", "In Pune, your city", "Gig work, like you prefer"]);
  });

  it("lists two skills and a count when the opening names more", () => {
    const result = scoreOpening(
      member({ skills: ["Carpentry", "Polishing", "Laminate fixing"] }),
      job({ skills: ["Laminate fixing", "Polishing", "Carpentry"] }),
    );
    assert.deepEqual(texts(result), ["Uses your skills: Carpentry, Polishing +1"]);
  });

  it("matches a trade and its work: Carpenter and Carpentry, Plumber and Plumbing", () => {
    assert.deepEqual(texts(scoreOpening(member({ skills: ["Carpentry"] }), job({ title: "Carpenter" }))), [
      "Uses your skill: Carpentry",
    ]);
    assert.deepEqual(texts(scoreOpening(member({ skills: ["Electrician"] }), job({ skills: ["Electrical works"] }))), [
      "Uses your skill: Electrician",
    ]);
    assert.deepEqual(texts(scoreOpening(member({ skills: ["Plumber"] }), gig({ trade: "Plumbing" }))), ["Uses your skill: Plumber"]);
    assert.deepEqual(texts(scoreOpening(member({ skills: ["Tiling"] }), gig({ title: "Tilers needed" }))), ["Uses your skill: Tiling"]);
  });

  it("never stretches a stem to a different trade", () => {
    assert.equal(scoreOpening(member({ skills: ["Electrician"] }), job({ title: "Electronics assembler" })).score, 0);
    assert.equal(scoreOpening(member({ skills: ["Plaster"] }), job({ title: "Plastic moulding operator" })).score, 0);
  });

  it("does not count a broad word as a shared skill", () => {
    assert.equal(scoreOpening(member({ skills: ["Engineer"] }), job({ title: "Sales engineer" })).score, 0);
  });

  it("scores nothing when the opening shares nothing", () => {
    const result = scoreOpening(member({ skills: ["Carpentry"] }), job({ title: "Electrician", skills: ["Wiring"] }));
    assert.deepEqual(result, { score: 0, reasons: [] });
  });
});

describe("opening match: roles, headline and title", () => {
  it("matches a role the member wants, including a broad one", () => {
    const wanted = member({ preferredRoles: ["Supervisor"] });
    assert.deepEqual(texts(scoreOpening(wanted, job({ title: "Site supervisor (Civil)" }))), ["Role you want: Supervisor"]);
    assert.deepEqual(texts(scoreOpening(member({ preferredRoles: ["site supervisor"] }), job({ title: "Site Supervisor" }))), [
      "Role you want: Site supervisor",
    ]);
  });

  it("does not match a role against a job's skill list", () => {
    assert.equal(scoreOpening(member({ preferredRoles: ["AutoCAD draughtsman"] }), job({ title: "Site engineer", skills: ["AutoCAD"] })).score, 0);
  });

  it("matches a part of the headline and skips the member's own city in it", () => {
    const headline = "Site engineer | Civil | Pune";
    assert.deepEqual(headlineSegments(headline, ["Pune"]), ["Site engineer", "Civil"]);
    const result = scoreOpening(
      member({ skills: ["AutoCAD"], headline, city: "Pune" }),
      job({ title: "Senior Site Engineer (Civil)", skills: ["Estimation"], city: "Pune" }),
    );
    assert.deepEqual(texts(result), ["Matches your headline: Site engineer", "In Pune, your city"]);
  });

  it("keeps a long headline part out of the reason text", () => {
    const result = scoreOpening(
      member({ skills: ["AutoCAD"], headline: "Site engineer for high-rise residential towers" }),
      job({ title: "Site Engineer" }),
    );
    assert.deepEqual(texts(result), ["Matches your headline"]);
  });

  it("does not repeat a matched skill as a headline match", () => {
    const result = scoreOpening(
      member({ skills: ["Carpentry"], headline: "Carpentry" }),
      job({ title: "Carpentry work", skills: ["Carpentry"] }),
    );
    assert.deepEqual(texts(result), ["Uses your skill: Carpentry"]);
  });

  it("matches an occupation title, but not a way of working", () => {
    const engineer = member({ skills: ["AutoCAD"], professionalTitle: "engineer" });
    assert.deepEqual(texts(scoreOpening(engineer, job({ title: "MEP Engineer" }))), ["Matches your title: Engineer"]);
    const office = member({ skills: ["AutoCAD"], professionalTitle: "white_collar" });
    assert.equal(scoreOpening(office, job({ title: "White collar role" })).score, 0);
  });
});

describe("opening match: places", () => {
  it("never treats a shared city alone as a fit for a member who said what they do", () => {
    const result = scoreOpening(member({ skills: ["Carpentry"], city: "Pune" }), job({ title: "Electrician", city: "Pune" }));
    assert.equal(result.score, 0);
  });

  it("uses the city for a member with no skills or roles yet", () => {
    const result = scoreOpening(member({ city: "Pune" }), job({ title: "Electrician", city: "Pune" }));
    assert.equal(result.score > 0, true);
    assert.deepEqual(texts(result), ["In Pune, your city"]);
  });

  it("names a place the member wants to work", () => {
    const result = scoreOpening(
      member({ skills: ["Tiling"], preferredPlaces: ["Mumbai"] }),
      job({ title: "Tile mason", skills: ["Tiling"], city: "Mumbai" }),
    );
    assert.deepEqual(texts(result), ["Uses your skill: Tiling", "In Mumbai, where you want to work"]);
  });

  it("names the locality only when the site is in the member's city", () => {
    const local = member({ skills: ["Carpentry"], city: "Pune", locality: "Hinjewadi" });
    assert.deepEqual(texts(scoreOpening(local, gig({ trade: "Carpentry", siteName: "Hinjewadi Phase 2, Pune" }))), [
      "Uses your skill: Carpentry",
      "In Hinjewadi, your locality",
    ]);
    assert.deepEqual(texts(scoreOpening(local, gig({ trade: "Carpentry", siteName: "Hinjewadi Phase 2" }))), [
      "Uses your skill: Carpentry",
    ]);
  });

  it("knows renamed cities and keeps Navi Mumbai apart from Mumbai", () => {
    assert.deepEqual(texts(scoreOpening(member({ city: "Bangalore" }), job({ city: "Bengaluru" }))), ["In Bengaluru, your city"]);
    assert.equal(scoreOpening(member({ city: "Mumbai" }), job({ city: "Navi Mumbai" })).score, 0);
    assert.equal(scoreOpening(member({ city: "Navi Mumbai" }), job({ city: "Mumbai" })).score, 0);
    assert.deepEqual(texts(scoreOpening(member({ city: "Mumbai" }), job({ city: "Mumbai Suburban" }))), ["In Mumbai, your city"]);
  });

  it("finds the member's city inside a gig's site address", () => {
    const result = scoreOpening(
      member({ skills: ["Carpentry"], city: "Pune" }),
      gig({ trade: "Carpentry", siteName: "Kharadi, Pune 411014" }),
    );
    assert.deepEqual(texts(result), ["Uses your skill: Carpentry", "In Pune, your city"]);
    assert.equal(
      scoreOpening(member({ city: "Pune" }), gig({ trade: "Carpentry", siteName: "Punekar Builders yard" })).score,
      0,
    );
  });

  it("prints a place typed in lower case with capitals", () => {
    const result = scoreOpening(member({ city: "pune" }), gig({ siteName: "Skyline Towers, Pune" }));
    assert.deepEqual(texts(result), ["In Pune, your city"]);
  });

  it("drops seed filler from a job's title and skills", () => {
    const target = job({ title: "Demonstration role", skills: ["Carpentry", "Demonstration skill"] });
    assert.equal(target.title, null);
    assert.deepEqual(target.kind === "job" ? target.skills : [], ["Carpentry"]);
  });

  it("ignores seed filler in place of a fact", () => {
    assert.equal(job({ city: "Demonstration site" }).place, null);
    assert.equal(scoreOpening(member({ city: "Demonstration site" }), job({ city: "Demonstration site" })).score, 0);
  });
});

describe("opening match: kind of work", () => {
  it("is added only to an opening that already fits", () => {
    const gigWorker = member({ availabilityStatus: "open_to_gigs", occupationMode: "blue_collar" });
    assert.equal(scoreOpening(gigWorker, gig({ title: "Helpers needed" })).score, 0);
  });

  it("follows the availability the member chose", () => {
    const jobs = member({ skills: ["Carpentry"], availabilityStatus: "open_to_jobs" });
    assert.deepEqual(texts(scoreOpening(jobs, job({ skills: ["Carpentry"], employmentType: "permanent" }))), [
      "Uses your skill: Carpentry",
      "Long-term role, like you prefer",
    ]);
    assert.deepEqual(texts(scoreOpening(jobs, job({ skills: ["Carpentry"], employmentType: "temporary" }))), [
      "Uses your skill: Carpentry",
    ]);
    const gigs = member({ skills: ["Carpentry"], availabilityStatus: "open_to_gigs" });
    assert.deepEqual(texts(scoreOpening(gigs, job({ skills: ["Carpentry"], employmentType: "temporary" }))), [
      "Uses your skill: Carpentry",
      "Short-term work, like you prefer",
    ]);
    const tradeWorker = member({ skills: ["Carpentry"], occupationMode: "blue_collar" });
    assert.deepEqual(texts(scoreOpening(tradeWorker, gig({ trade: "Carpentry" }))), [
      "Uses your skill: Carpentry",
      "For gig workers, like you",
    ]);
  });
});

describe("rankOpenings", () => {
  it("puts the best fit first, keeps list order on ties and drops non-matches", () => {
    const viewer = member({ skills: ["Carpentry"], city: "Pune" });
    const openings = [
      { id: "a", title: "Carpenter", skills: [], city: "Pune" },
      { id: "b", title: "Furniture work", skills: ["Carpentry"], city: "Mumbai" },
      { id: "c", title: "Kitchen fitter", skills: ["Carpentry"], city: "Pune" },
      { id: "d", title: "Wardrobe fitter", skills: ["Carpentry"], city: "Delhi" },
    ];
    const toTarget = (row: (typeof openings)[number]) =>
      jobMatchTarget({ title: row.title, skills: row.skills, city: row.city, employmentType: "contract" });
    // "Carpenter" in a title names the member's Carpentry, so a and c tie and keep list order.
    assert.deepEqual(
      rankOpenings(openings, viewer, toTarget).map((row) => row.item.id),
      ["a", "c", "b", "d"],
    );
    assert.deepEqual(
      rankOpenings(openings, viewer, toTarget, 2).map((row) => row.item.id),
      ["a", "c"],
    );
    assert.deepEqual(rankOpenings(openings, member(), toTarget), []);
  });
});

describe("specialisation and summary", () => {
  it("names the member's specialisation when the opening asks for it", () => {
    const viewer = member({ specialisations: ["Modular kitchens"], city: "Pune" });
    const result = scoreOpening(viewer, job({ title: "Kitchen fitter", skills: ["Modular kitchen"], city: "Pune" }));
    assert.deepEqual(texts(result), ["Your specialisation: Modular kitchens", "In Pune, your city"]);
    assert.equal(result.summary, "Modular kitchens · Pune");
  });

  it("sums up a match in the member's own words", () => {
    const result = scoreOpening(member({ skills: ["Carpentry"], city: "pune" }), gig({ trade: "Carpentry", siteName: "Skyline, Pune" }));
    assert.equal(result.summary, "Carpentry · Pune");
    assert.equal(scoreOpening(member({ skills: ["Carpentry"] }), job({ title: "Electrician" })).summary, undefined);
    assert.equal(scoreOpening(member({ city: "Pune" }), job({ city: "Pune" })).summary, "Pune");
  });

  it("is not thin when only a specialisation is stated", () => {
    assert.equal(openingMatchReadiness(member({ specialisations: ["Tiling"] })).thin, false);
  });
});

describe("matchMemberFrom", () => {
  const profile: MatchProfile = {
    preferredRoles: [" Carpenter ", "carpenter", ""],
    professionalTitle: "skilled_trade",
    headline: "  Carpenter  in Pune ",
    city: " Pune ",
    locality: null,
    preferredWorkLocations: ["Mumbai", "Pune West"],
    preferredCities: ["mumbai", "Thane"],
    occupationMode: "blue_collar",
    availabilityStatus: "open_to_gigs",
  };

  it("drops the unnamed-skill fallback, blanks and repeats", () => {
    const viewer = matchMemberFrom(profile, ["Carpentry", "Skill", "carpentry", "  ", "Polishing"]);
    assert.deepEqual(viewer.skills, ["Carpentry", "Polishing"]);
    assert.deepEqual(viewer.preferredRoles, ["Carpenter"]);
    assert.equal(viewer.headline, "Carpenter in Pune");
    assert.equal(viewer.city, "Pune");
    assert.deepEqual(viewer.preferredPlaces, ["Mumbai", "Pune West", "Thane"]);
  });

  it("splits roles and the specialisation the member typed as one line", () => {
    assert.deepEqual(splitStatedLabels(["Carpenter / Joiner; Polisher", null, " | "]), ["Carpenter", "Joiner", "Polisher", "", ""]);
    const viewer = matchMemberFrom({ ...profile, preferredRoles: ["Carpenter / Joiner"], specialisation: "Joiner, Modular kitchens" }, []);
    assert.deepEqual(viewer.preferredRoles, ["Carpenter", "Joiner"]);
    assert.deepEqual(viewer.specialisations, ["Modular kitchens"]);
    assert.deepEqual(matchMemberFrom(profile, []).specialisations, []);
  });

  it("never matches on the unnamed-skill fallback", () => {
    const viewer = matchMemberFrom({ ...profile, preferredRoles: [], headline: null, city: null, preferredWorkLocations: [], preferredCities: [] }, [
      "Skill",
    ]);
    assert.equal(scoreOpening(viewer, job({ title: "Skilled mason" })).score, 0);
  });
});

describe("matchLabelsOverlap", () => {
  it("agrees with labelsOverlap on the board", () => {
    const labels = [
      "Auto-CAD",
      "auto cad",
      "Interior design",
      "interior designer",
      "Civil",
      "Civil engineer",
      "HVAC",
      "HVAC engineer",
      "Site engineer",
      "Site supervisor",
      "Project manager",
      "Site manager",
      "Manager",
      "Structural engineer",
      "Carpentry",
      "Carpenter",
      "Bar bending",
      "Steel fixing",
      "Plumbing & sanitary",
      "Plumbing",
      "AutoCAD draughtsman",
      "Electrician",
      "Electrical works",
      "Electronics",
      "Plumber",
      "Tiler",
      "Floor tiling",
      "Contractor",
      "Contract site engineer",
      "Helpers",
    ];
    for (const left of labels) {
      for (const right of labels) {
        assert.equal(matchLabelsOverlap(left, right), labelsOverlap(left, right), `${left} / ${right}`);
      }
    }
  });
});

describe("readiness and copy", () => {
  it("asks a brand-new member for skills, roles and a city", () => {
    const readiness = openingMatchReadiness(member());
    assert.deepEqual(readiness, {
      canMatch: false,
      thin: true,
      missingSkills: true,
      missingRoles: true,
      missingPlace: true,
      openToRoles: false,
      openToGigs: false,
    });
    assert.deepEqual(forYouNudgeLinks(readiness), [
      { editor: "skill", label: "Add skills" },
      { editor: "availability", label: "Add roles and city" },
    ]);
  });

  it("can still match a member with only a city or a headline", () => {
    assert.equal(openingMatchReadiness(member({ city: "Pune" })).canMatch, true);
    assert.equal(openingMatchReadiness(member({ headline: "Electrician" })).canMatch, true);
    assert.equal(openingMatchReadiness(member({ professionalTitle: "gig_worker" })).canMatch, false);
  });

  it("asks only for what is missing", () => {
    const readiness = openingMatchReadiness(member({ skills: ["Carpentry"], city: "Pune" }));
    assert.equal(readiness.thin, false);
    assert.deepEqual(forYouNudgeLinks(readiness), [{ editor: "availability", label: "Add roles you want" }]);
    assert.deepEqual(forYouNudgeLinks(openingMatchReadiness(member({ preferredRoles: ["Mason"] }))), [
      { editor: "skill", label: "Add skills" },
      { editor: "availability", label: "Add your city" },
    ]);
  });

  it("tells only members looking for that kind of work that nothing matched", () => {
    const skilled = { skills: ["Carpentry"] };
    const shows = (overrides: Partial<OpeningMatchMember>, noun: "role" | "gig") =>
      forYouShowsEmptyLine(openingMatchReadiness(member({ ...skilled, ...overrides })), noun);
    assert.equal(shows({ availabilityStatus: "not_looking" }, "role"), false);
    assert.equal(shows({ availabilityStatus: "open_to_jobs" }, "role"), true);
    assert.equal(shows({ availabilityStatus: "open_to_jobs" }, "gig"), false);
    assert.equal(shows({ availabilityStatus: "open_to_gigs" }, "gig"), true);
    assert.equal(shows({ availabilityStatus: "available_immediately" }, "gig"), true);
    assert.equal(shows({ availabilityStatus: "open_to_opportunities" }, "role"), true);
    // A thin passport gets the nudge instead of this line.
    assert.equal(forYouShowsEmptyLine(openingMatchReadiness(member({ availabilityStatus: "open_to_jobs" })), "role"), false);
  });

  it("says what was looked for when nothing open names it", () => {
    assert.equal(
      forYouEmptyLine(openingMatchReadiness(member({ skills: ["Carpentry"] })), "role"),
      "None of the newest open roles name your skills yet.",
    );
    assert.equal(
      forYouEmptyLine(openingMatchReadiness(member({ skills: ["Carpentry"], preferredRoles: ["Carpenter"] })), "gig"),
      "None of the newest open gigs name your skills or the roles you want yet.",
    );
  });
});
