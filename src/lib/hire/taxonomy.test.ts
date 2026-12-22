import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PublicProfile } from "@/lib/types/identity";
import {
  HIRE_MIN_INDEXABLE,
  buildHireIndex,
  buildHireIntro,
  cityOf,
  cleanHireLabel,
  countLivePeople,
  findCity,
  findCombo,
  findTrade,
  groupHireIndex,
  hireCity,
  hireIntroCounts,
  hireIntroLead,
  hireListedPeople,
  hireListingRule,
  hireNeutralWording,
  hirePageIndexable,
  hirePairIndexable,
  isHireDemoOrganisation,
  namesPeople,
  hirePageTitle,
  hirePath,
  hireSitemapPaths,
  hireSlug,
  isHireSlug,
  curatedTradesWithoutLive,
  listDemoHirePairs,
  liveHireCities,
  splitSkillLinks,
  matchHirePeople,
  midSentence,
  pluraliseRole,
  relatedHireLinks,
  toHirePerson,
  tradeHeading,
  tradeMentions,
} from "@/lib/hire/taxonomy";

const live = (n: number) => `3f2b8c1e-7d4a-4f6b-9a1c-2e5d8f0b7c${String(n).padStart(2, "0")}`;
const demo = (n: number) => `a0000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

function profile(id: string, over: Partial<PublicProfile> = {}): PublicProfile {
  return {
    id,
    handle: `h-${id.slice(-4)}`,
    fullName: `Person ${id.slice(-2)}`,
    headline: null,
    about: null,
    avatarPath: null,
    coverPath: null,
    occupationMode: "blue_collar",
    professionalTitle: null,
    classification: null,
    workerPassportId: null,
    currentOrganisationId: null,
    city: "Bengaluru",
    state: null,
    country: "IN",
    locality: null,
    languages: [],
    preferredWorkLocations: [],
    workPreference: null,
    availabilityStatus: "open_to_gigs",
    willingToRelocate: false,
    willingToTravel: false,
    arrangement: "on_site",
    preferredRoles: ["Electrician"],
    preferredCities: [],
    website: null,
    emailVisibleTo: "none",
    aboutVisibleTo: "public",
    locationVisibleTo: "public",
    availabilityVisibleTo: "public",
    connectionsVisibleTo: "public",
    activityVisibleTo: "public",
    projectsVisibleTo: "public",
    experienceVisibleTo: "public",
    yearsExperience: null,
    specialisation: null,
    industriesServed: [],
    professionalInterests: [],
    identityVerified: false,
    employmentVerified: false,
    tradeVerified: false,
    ...over,
  };
}

describe("hireSlug", () => {
  it("makes plain hyphenated ASCII", () => {
    assert.equal(hireSlug("  HSE  Officer "), "hse-officer");
    assert.equal(hireSlug("Painter & Decorator"), "painter-and-decorator");
    assert.equal(hireSlug("Thiruvananthapuram (Trivandrum)"), "thiruvananthapuram-trivandrum");
    assert.equal(hireSlug("São Tomé"), "sao-tome");
  });
  it("returns empty for nothing usable and never ends in a hyphen", () => {
    assert.equal(hireSlug(null), "");
    assert.equal(hireSlug("///"), "");
    assert.equal(hireSlug("बेंगलुरु"), "");
    const long = hireSlug(`${"a".repeat(59)} bcd`);
    assert.ok(long.length <= 60 && !long.endsWith("-"));
  });
  it("round-trips through isHireSlug, which rejects anything else", () => {
    assert.ok(isHireSlug(hireSlug("Electrical supervisor")));
    for (const bad of ["", "Electrician", "a--b", "-a", "a-", "a/b", "a%20b", "../x", "a".repeat(61), undefined, null]) {
      assert.equal(isHireSlug(bad), false, String(bad));
    }
  });
});

describe("cleanHireLabel", () => {
  it("keeps short plain labels and collapses whitespace", () => {
    assert.equal(cleanHireLabel("  Site   engineer "), "Site engineer");
    assert.equal(cleanHireLabel("MEP / HVAC technician"), "MEP / HVAC technician");
    assert.equal(cleanHireLabel("3D visualiser"), "3D visualiser");
  });
  it("drops links, handles, phone numbers, sentences and noise", () => {
    for (const bad of [
      "",
      "x",
      "Best plumber call 9876543210",
      "plumber www.example.com",
      "see https://x.y",
      "@plumber_blr",
      "plumber, electrician; everything <b>",
      "I can do any kind of electrical work you need",
      "a".repeat(41),
      "12 34",
    ]) {
      assert.equal(cleanHireLabel(bad), null, bad);
    }
  });
});

describe("cities, digits and demonstration organisations", () => {
  it("reads the city before the first comma", () => {
    assert.deepEqual(hireCity("Bengaluru, Karnataka"), { slug: "bengaluru", label: "Bengaluru" });
    assert.deepEqual(hireCity(" Navi Mumbai ,Maharashtra, India"), { slug: "navi-mumbai", label: "Navi Mumbai" });
    assert.deepEqual(cityOf(toHirePerson(profile(live(1), { city: "Pune, MH" }))), { slug: "pune", label: "Pune" });
    assert.equal(hireCity(", Karnataka"), null);
    assert.equal(hireCity(null), null);
  });
  it("has no slug for a city written only in a non-Latin script", () => {
    assert.equal(hireCity("बेंगलुरु"), null);
  });
  it("drops labels with more than three digits however they are spaced", () => {
    assert.equal(cleanHireLabel("WhatsApp 98 76 54"), null);
    assert.equal(cleanHireLabel("Call 9 8 7 6"), null);
    assert.equal(cleanHireLabel("Sector 62"), "Sector 62");
    assert.equal(cleanHireLabel("ISO 900"), "ISO 900");
  });
  it("recognises demonstration organisations by id shape or network seed slug", () => {
    assert.equal(isHireDemoOrganisation({ id: demo(1), slug: "acme" }), true);
    assert.equal(isHireDemoOrganisation({ id: "b2100000-0000-4000-8000-00000000001f", slug: "demo-net-contractor-31" }), true);
    assert.equal(isHireDemoOrganisation({ id: live(1), slug: "acme-interiors" }), false);
    assert.equal(isHireDemoOrganisation({ id: live(1), slug: "my-demo-net-co" }), false);
  });
});

describe("pluraliseRole, midSentence, headings", () => {
  it("leaves activities, fields and combined labels alone and keeps a trailing bracket in place", () => {
    assert.equal(pluraliseRole("Carpentry"), "Carpentry");
    assert.equal(pluraliseRole("Masonry"), "Masonry");
    assert.equal(pluraliseRole("Brickwork"), "Brickwork");
    assert.equal(pluraliseRole("Steel fabrication"), "Steel fabrication");
    assert.equal(pluraliseRole("Electrician / Plumber"), "Electrician / Plumber");
    assert.equal(pluraliseRole("Site Supervisor (Civil)"), "Site Supervisors (Civil)");
    assert.equal(pluraliseRole("Fabrication (MS)"), "Fabrication (MS)");
    assert.equal(namesPeople("Electrician"), true);
    assert.equal(namesPeople("Site Supervisor (Civil)"), true);
    assert.equal(namesPeople("Carpentry"), false);
    assert.equal(namesPeople("Plumbing"), false);
  });
  it("words an activity role without calling people by it", () => {
    const trade = { label: "Carpentry", kind: "role" as const };
    const city = { label: "Pune" };
    assert.equal(hirePageTitle(trade, city), "Carpentry in Pune");
    assert.equal(
      buildHireIntro({ trade, city, professionals: 0, gigWorkers: 2, demo: 0, viaRole: 2, viaSkill: 0 }),
      "2 members on IDENTITI name Carpentry as a title, preferred role or skill and give Pune as their city. All 2 are gig workers. Only public passports are counted.",
    );
    assert.equal(
      buildHireIntro({ trade, city, professionals: 0, gigWorkers: 0, demo: 1 }),
      "No live passport lists Carpentry in Pune yet. 1 demonstration record is shown separately and is not counted. Only public passports are counted.",
    );
    assert.match(hireListingRule(trade, city), /professional title, a stated preferred role or a listed skill is Carpentry/);
    assert.match(hireListingRule({ label: "Electrician", kind: "role" }, city, { viaRole: 2, viaSkill: 0 }), /title or a stated preferred role is Electrician/);
    assert.match(hireListingRule({ label: "Revit", kind: "skill" }, city, { viaRole: 0, viaSkill: 2 }), /lists Revit as a skill/);
    assert.match(hireListingRule({ label: "Revit", kind: "skill" }, city, { viaRole: 1, viaSkill: 2 }), /preferred role or a listed skill is Revit/);
  });
  it("pluralises role nouns and leaves plurals and activities alone", () => {
    assert.equal(pluraliseRole("Electrician"), "Electricians");
    assert.equal(pluraliseRole("HSE officer"), "HSE officers");
    assert.equal(pluraliseRole("Project controls"), "Project controls");
    assert.equal(pluraliseRole("Welding"), "Welding");
    assert.equal(pluraliseRole("Site foreman"), "Site foremen");
    assert.equal(pluraliseRole("Quantity surveyor"), "Quantity surveyors");
    assert.equal(pluraliseRole("Site secretary"), "Site secretaries");
    assert.equal(pluraliseRole("Tile fixer and finish"), "Tile fixer and finishes");
  });
  it("lower-cases a leading capital but not an acronym", () => {
    assert.equal(midSentence("Electricians"), "electricians");
    assert.equal(midSentence("HSE officers"), "HSE officers");
    assert.equal(midSentence("3D visualisers"), "3D visualisers");
  });
  it("names people for role trades and the skill for skill trades", () => {
    assert.equal(tradeHeading({ label: "Electrician", kind: "role" }), "Electricians");
    assert.equal(tradeHeading({ label: "Structural welding", kind: "skill" }), "Structural welding");
    assert.equal(hirePageTitle({ label: "Electrician", kind: "role" }, { label: "Bengaluru" }), "Electricians in Bengaluru");
    assert.equal(hirePath("electrician", "bengaluru"), "/hire/electrician/bengaluru");
  });
});

describe("privacy", () => {
  it("hides the city when location is not public, so the person is in no city", () => {
    const person = toHirePerson(profile(live(1), { locationVisibleTo: "connections" }));
    assert.equal(cityOf(person), null);
    assert.deepEqual(buildHireIndex([person]).combos, []);
  });
  it("drops preferred roles when availability is not public", () => {
    const person = toHirePerson(profile(live(1), { availabilityVisibleTo: "recruiters" }), ["Wiring"]);
    assert.deepEqual(
      tradeMentions(person).map((mention) => mention.slug),
      ["wiring"],
    );
    assert.equal(person.profile.availabilityStatus, "not_looking");
  });
});

describe("tradeMentions", () => {
  it("uses occupation-naming titles only, plus stated roles and skills, one per slug", () => {
    const person = toHirePerson(
      profile(live(1), { professionalTitle: "architect", preferredRoles: ["architect", "Interior designer", "call 9876543210"] }),
      ["Revit", "Architect"],
    );
    assert.deepEqual(
      tradeMentions(person).map((mention) => [mention.slug, mention.kind]),
      [
        ["architect", "role"],
        ["interior-designer", "role"],
        ["revit", "skill"],
      ],
    );
    const classOnly = toHirePerson(profile(live(2), { professionalTitle: "gig_worker", preferredRoles: [] }));
    assert.deepEqual(tradeMentions(classOnly), []);
  });
});

describe("buildHireIndex", () => {
  const people = [
    toHirePerson(profile(live(1))),
    toHirePerson(profile(live(2), { city: "bengaluru ", preferredRoles: ["electrician"] })),
    toHirePerson(profile(live(3), { city: "Pune", occupationMode: "white_collar", preferredRoles: ["Electrician"] }), ["Structural welding"]),
    toHirePerson(profile(demo(1), { city: "Pune", preferredRoles: ["Carpenter"] })),
    toHirePerson(profile(demo(2), { city: "Bengaluru" })),
    toHirePerson(profile(live(4), { city: null })),
    toHirePerson(profile(live(5), { preferredRoles: [] })),
    toHirePerson(profile(live(1))),
  ];
  const index = buildHireIndex(people, ["Structural welding"]);

  it("merges spellings by slug and labels with the most used one", () => {
    assert.deepEqual(index.cities, [
      { slug: "bengaluru", label: "Bengaluru" },
      { slug: "pune", label: "Pune" },
    ]);
    assert.deepEqual(index.trades, [
      { slug: "carpenter", label: "Carpenter", kind: "role", curated: false },
      { slug: "electrician", label: "Electrician", kind: "role", curated: false },
      { slug: "structural-welding", label: "Structural welding", kind: "skill", curated: true },
    ]);
  });

  it("counts live and demonstration people apart, each person once", () => {
    assert.deepEqual(findCombo(index, "electrician", "bengaluru"), { tradeSlug: "electrician", citySlug: "bengaluru", real: 2, demo: 1 });
    assert.deepEqual(findCombo(index, "electrician", "pune"), { tradeSlug: "electrician", citySlug: "pune", real: 1, demo: 0 });
    assert.deepEqual(findCombo(index, "carpenter", "pune"), { tradeSlug: "carpenter", citySlug: "pune", real: 0, demo: 1 });
    assert.equal(findCombo(index, "carpenter", "bengaluru"), null);
    assert.equal(countLivePeople(people, ["Structural welding"]), 3);
  });

  it("prefers a constant over member spelling for the label and kind", () => {
    const mixed = buildHireIndex(
      [toHirePerson(profile(live(1), { preferredRoles: ["ARCHITECT"] })), toHirePerson(profile(live(2), { professionalTitle: "architect", preferredRoles: [] }))],
    );
    assert.deepEqual(mixed.trades, [{ slug: "architect", label: "Architect", kind: "role", curated: true }]);
  });

  it("gives a trade the same kind whatever order people are read in", () => {
    const asRole = toHirePerson(profile(live(1), { preferredRoles: ["Waterproofing"] }));
    const asSkill = toHirePerson(profile(live(2), { preferredRoles: [] }), ["Waterproofing"]);
    for (const order of [[asRole, asSkill], [asSkill, asRole]]) {
      assert.deepEqual(buildHireIndex(order).trades, [{ slug: "waterproofing", label: "Waterproofing", kind: "role", curated: false }]);
      assert.deepEqual(buildHireIndex(order, ["Waterproofing"]).trades, [
        { slug: "waterproofing", label: "Waterproofing", kind: "skill", curated: true },
      ]);
    }
  });

  it("never treats the workforce classification as a trade", () => {
    const person = toHirePerson(profile(live(1), { classification: "gig_spot_worker", preferredRoles: [] }));
    assert.deepEqual(tradeMentions(person), []);
    assert.deepEqual(buildHireIndex([person]).trades, []);
  });

  it("looks up only well-formed, known slugs", () => {
    assert.equal(findTrade(index, "electrician")?.label, "Electrician");
    assert.equal(findTrade(index, "plumber"), null);
    assert.equal(findTrade(index, "Electrician"), null);
    assert.equal(findCity(index, "pune")?.label, "Pune");
    assert.equal(findCity(index, "../pune"), null);
  });

  it("groups live pairs with live counts and keeps demonstration-only pairs apart", () => {
    const liveGroups = groupHireIndex(index, "live");
    assert.deepEqual(
      liveGroups.map((group) => [group.trade.slug, group.total, group.cities.map((item) => `${item.city.slug}:${item.count}`)]),
      [
        ["electrician", 3, ["bengaluru:2", "pune:1"]],
        ["structural-welding", 1, ["pune:1"]],
      ],
    );
    assert.deepEqual(
      groupHireIndex(index, "demo").map((group) => [group.trade.slug, group.total]),
      [["carpenter", 1]],
    );
  });

  it("matches people for one pair, live apart from demonstration, by directory", () => {
    const matches = matchHirePeople(people, "electrician", "bengaluru", ["Structural welding"]);
    assert.deepEqual(matches.gigWorkers.map((person) => person.profile.id), [live(1), live(2)]);
    assert.deepEqual(matches.professionals, []);
    assert.deepEqual(matches.demoGigWorkers.map((person) => person.profile.id), [demo(2)]);
    const pune = matchHirePeople(people, "electrician", "pune");
    assert.deepEqual(pune.professionals.map((person) => person.profile.id), [live(3)]);
    assert.deepEqual(hireIntroCounts(matches), {
      professionals: 0,
      gigWorkers: 2,
      demo: 1,
      identityVerified: 0,
      openToWork: 2,
      viaRole: 3,
      viaSkill: 0,
    });
  });

  it("records how each matched person names the trade", () => {
    const pair = [
      toHirePerson(profile(live(1), { preferredRoles: ["Waterproofing"] })),
      toHirePerson(profile(live(2), { preferredRoles: [] }), ["Waterproofing"]),
    ];
    const matches = matchHirePeople(pair, "waterproofing", "bengaluru", ["Waterproofing"]);
    assert.equal(matches.viaRole, 1);
    assert.equal(matches.viaSkill, 1);
    assert.equal(hireNeutralWording({ label: "Waterproofing", kind: "skill" }, matches), true);
    assert.equal(
      buildHireIntro({ trade: { label: "Waterproofing", kind: "skill" }, city: { label: "Bengaluru" }, ...hireIntroCounts(matches) }),
      "2 members on IDENTITI name Waterproofing as a title, preferred role or skill and give Bengaluru as their city. All 2 are gig workers. 2 of 2 publicly say they are open to work. Only public passports are counted.",
    );
  });

  it("lists in structured data only the rows a page renders", () => {
    const many = Array.from({ length: 5 }, (_, i) => toHirePerson(profile(live(10 + i))));
    const matches = matchHirePeople(many, "electrician", "bengaluru");
    assert.equal(matches.gigWorkers.length, 5);
    assert.deepEqual(
      hireListedPeople(matches, 2).map((person) => person.profile.id),
      [live(10), live(11)],
    );
    assert.equal(hireListedPeople(matches).length, 5);
  });

  it("links other cities and trades that exist, flagging demonstration-only ones", () => {
    const related = relatedHireLinks(index, "electrician", "pune");
    assert.deepEqual(related.cities, [{ href: "/hire/electrician/bengaluru", label: "Bengaluru", real: 2, demoOnly: false }]);
    assert.deepEqual(related.trades, [
      { href: "/hire/structural-welding/pune", label: "Structural welding", real: 1, demoOnly: false },
      { href: "/hire/carpenter/pune", label: "Carpenters", real: 0, demoOnly: true },
    ]);
  });

  it("lists sitemap paths only for pairs that pass the thin-content rule", () => {
    assert.deepEqual(hireSitemapPaths(index), []);
    const welders = [1, 2, 3].map((n) => toHirePerson(profile(live(20 + n), { preferredRoles: [] }), ["Structural welding"]));
    const more = buildHireIndex([...people, ...welders], ["Structural welding"]);
    assert.deepEqual(hireSitemapPaths(more), ["/hire", "/hire/structural-welding/bengaluru"]);
  });

  it("keeps a trade named only by member text out of the sitemap, however many state it", () => {
    const stated = buildHireIndex([...people, toHirePerson(profile(live(6)))]);
    assert.equal(findCombo(stated, "electrician", "bengaluru")?.real, 3);
    assert.deepEqual(hireSitemapPaths(stated), []);
    const abusive = buildHireIndex([1, 2, 3].map((n) => toHirePerson(profile(live(30 + n), { preferredRoles: ["Fraud XYZ Builders"] }))));
    assert.equal(findTrade(abusive, "fraud-xyz-builders")?.curated, false);
    assert.deepEqual(hireSitemapPaths(abusive), []);
  });
});

describe("hirePageIndexable", () => {
  it("needs at least three live results", () => {
    assert.equal(HIRE_MIN_INDEXABLE, 3);
    assert.equal(hirePageIndexable(0), false);
    assert.equal(hirePageIndexable(2), false);
    assert.equal(hirePageIndexable(3), true);
    assert.equal(hirePageIndexable(Number.NaN), false);
  });
  it("also needs a curated trade and a complete read", () => {
    assert.equal(hirePairIndexable({ curated: true }, 3), true);
    assert.equal(hirePairIndexable({ curated: true }, 2), false);
    assert.equal(hirePairIndexable({ curated: false }, 30), false);
    assert.equal(hirePairIndexable({ curated: true }, 30, false), false);
  });
});

describe("buildHireIntro", () => {
  const trade = { label: "Electrician", kind: "role" as const };
  const city = { label: "Bengaluru" };
  it("states the counts and nothing else", () => {
    assert.equal(
      buildHireIntro({ trade, city, professionals: 1, gigWorkers: 3, demo: 0, identityVerified: 2, openToWork: 1 }),
      "4 electricians on IDENTITI give Bengaluru as their city. That is 1 professional and 3 gig workers. 2 of 4 have a verified identity. 1 of 4 publicly says they are open to work. Only public passports are counted.",
    );
  });
  it("handles one person and a single directory", () => {
    assert.equal(
      buildHireIntro({ trade, city, professionals: 0, gigWorkers: 1, demo: 0 }),
      "1 electrician on IDENTITI gives Bengaluru as their city. Only public passports are counted.",
    );
    assert.equal(
      buildHireIntro({ trade: { label: "HSE officer", kind: "role" }, city, professionals: 2, gigWorkers: 0, demo: 0 }),
      "2 HSE officers on IDENTITI give Bengaluru as their city. All 2 are professionals. Only public passports are counted.",
    );
  });
  it("describes skill trades as listed skills", () => {
    assert.equal(
      buildHireIntro({ trade: { label: "Structural welding", kind: "skill" }, city, professionals: 0, gigWorkers: 1, demo: 0 }),
      "1 member on IDENTITI lists Structural welding as a skill and gives Bengaluru as their city. Only public passports are counted.",
    );
  });
  it("never counts demonstration records as live", () => {
    assert.equal(
      buildHireIntro({ trade, city, professionals: 0, gigWorkers: 0, demo: 2, identityVerified: 2, openToWork: 2 }),
      "No live passport is listed for electricians in Bengaluru yet. 2 demonstration records are shown separately and are not counted. Only public passports are counted.",
    );
    assert.match(
      buildHireIntro({ trade, city, professionals: 0, gigWorkers: 3, demo: 1 }),
      /^3 electricians .* All 3 are gig workers\. 1 demonstration record is shown separately and is not counted\./,
    );
  });
});

describe("listDemoHirePairs", () => {
  const catalogue = ["Revit"];
  const people = [
    // Title, a stated role and two skills: one person, one pair (the title).
    toHirePerson(profile(demo(1), { professionalTitle: "architect", preferredRoles: ["Design lead"], city: "Pune" }), [
      "Architecture",
      "Revit",
    ]),
    // No occupation title: the first stated role stands for the person, not the skill.
    toHirePerson(profile(demo(2), { preferredRoles: ["Welder"], city: "Ahmedabad" }), ["Structural welding"]),
    toHirePerson(profile(demo(3), { preferredRoles: ["Welder"], city: "Ahmedabad" })),
    // Skills only.
    toHirePerson(profile(demo(4), { preferredRoles: [], city: "Surat" }), ["Bar bending schedule"]),
    // A live electrician in Pune, and a demonstration one whose role pair is therefore live.
    toHirePerson(profile(live(1), { preferredRoles: ["Electrician"], city: "Pune" })),
    toHirePerson(profile(demo(5), { preferredRoles: ["Electrician"], city: "Pune" }), ["Wiring"]),
    // Nothing public to pair.
    toHirePerson(profile(demo(6), { preferredRoles: ["Mason"], city: "Pune", locationVisibleTo: "connections" })),
  ];
  const index = buildHireIndex(people, catalogue);

  it("lists one pair per demonstration record, by title, then stated role, then skill", () => {
    assert.deepEqual(
      listDemoHirePairs(people, index, catalogue).map((pair) => [tradeHeading(pair.trade), pair.city.label, pair.count]),
      [
        ["Architects", "Pune", 1],
        ["Bar bending schedule", "Surat", 1],
        ["Welders", "Ahmedabad", 2],
        ["Wiring", "Pune", 1],
      ],
    );
  });

  it("lists fewer pairs than the per-trade grouping, and only pairs that exist with no live member", () => {
    const pairs = listDemoHirePairs(people, index, catalogue);
    const grouped = groupHireIndex(index, "demo").flatMap((group) => group.cities);
    assert.ok(pairs.length < grouped.length);
    for (const pair of pairs) {
      const combo = findCombo(index, pair.trade.slug, pair.city.slug);
      assert.ok(combo && combo.real === 0 && combo.demo >= pair.count, pair.trade.slug);
    }
    assert.equal(pairs.some((pair) => pair.trade.slug === "electrician"), false);
  });

  it("ignores live records and repeated rows", () => {
    assert.deepEqual(listDemoHirePairs([people[4]!], index, catalogue), []);
    const twice = listDemoHirePairs([people[1]!, people[1]!], index, catalogue);
    assert.deepEqual(twice.map((pair) => pair.count), [1]);
  });
});

describe("splitSkillLinks", () => {
  it("takes catalogue names from profile_skills links, however long the catalogue is", () => {
    const { skillsByProfile, catalogueSkills } = splitSkillLinks(
      [
        ["p1", "Welding", "catalogue"],
        ["p1", "Night shift rigging", "stated"],
        ["p2", "welding", "catalogue"],
        ["p2", "AutoCAD", "stated"],
      ],
      ["AutoCAD", ""],
    );
    assert.deepEqual(skillsByProfile.get("p1"), ["Welding", "Night shift rigging"]);
    assert.deepEqual(skillsByProfile.get("p2"), ["welding", "AutoCAD"]);
    assert.deepEqual(catalogueSkills, ["AutoCAD", "Welding"]);
  });

  it("keeps a linked catalogue skill curated when the directory read did not return it", () => {
    const person = (n: number) => toHirePerson(profile(live(n), { preferredRoles: [], city: "Pune" }), ["Welding"]);
    const people = [person(1), person(2), person(3)];
    const links = people.map((item) => [item.profile.id, "Welding", "catalogue"] as const);
    // A directory read capped before "Welding": the old source of the curated set.
    assert.deepEqual(hireSitemapPaths(buildHireIndex(people, ["Carpentry"])), []);
    const { catalogueSkills } = splitSkillLinks(links, ["Carpentry"]);
    assert.deepEqual(hireSitemapPaths(buildHireIndex(people, catalogueSkills)), ["/hire", "/hire/welding/pune"]);
    // Member-written skill text alone never becomes curated.
    const stated = splitSkillLinks(people.map((item) => [item.profile.id, "Welding", "stated"] as const), ["Carpentry"]);
    assert.deepEqual(hireSitemapPaths(buildHireIndex(people, stated.catalogueSkills)), []);
  });
});

describe("hireIntroLead, liveHireCities and curatedTradesWithoutLive", () => {
  it("leads the intro with the same first sentence buildHireIntro starts with", () => {
    const trade = { label: "Electrician", kind: "role" as const };
    const city = { label: "Bengaluru" };
    const input = { trade, city, professionals: 1, gigWorkers: 3, demo: 1 };
    assert.equal(hireIntroLead(input), "4 electricians on IDENTITI give Bengaluru as their city.");
    assert.ok(buildHireIntro(input).startsWith(hireIntroLead(input)));
    assert.equal(
      hireIntroLead({ trade, city, professionals: 0, gigWorkers: 0 }),
      "No live passport is listed for electricians in Bengaluru yet.",
    );
  });

  it("counts each live person once per city and leaves demonstration records and the tradeless out", () => {
    const people = [
      toHirePerson(profile(live(1), { city: "Pune", preferredRoles: ["Welder", "Fitter"] }), ["Structural welding"]),
      toHirePerson(profile(live(2), { city: "pune", preferredRoles: ["Mason"] })),
      toHirePerson(profile(live(3), { city: "Mumbai", preferredRoles: ["Welder"] })),
      toHirePerson(profile(live(4), { city: "Delhi", preferredRoles: [] })),
      toHirePerson(profile(demo(1), { city: "Delhi", preferredRoles: ["Carpenter"] })),
      toHirePerson(profile(live(1), { city: "Pune", preferredRoles: ["Welder"] })),
    ];
    const index = buildHireIndex(people, ["Structural welding"]);
    assert.deepEqual(
      liveHireCities(people, index, ["Structural welding"]).map(({ city, count }) => [city.label, count]),
      [
        ["Pune", 2],
        ["Mumbai", 1],
      ],
    );
  });

  it("offers curated trades without a live member, never member-written ones or live ones", () => {
    const people = [
      toHirePerson(profile(live(1), { city: "Pune", preferredRoles: ["Welder"] })),
      toHirePerson(profile(demo(1), { city: "Pune", professionalTitle: "engineer", preferredRoles: ["Shuttering hand"] }), [
        "Structural welding",
      ]),
      toHirePerson(profile(demo(2), { city: "Delhi", preferredRoles: ["Welder"] })),
    ];
    const index = buildHireIndex(people, ["Structural welding"]);
    assert.deepEqual(
      curatedTradesWithoutLive(index).map((trade) => trade.label),
      ["Engineer", "Structural welding"],
    );
  });
});
