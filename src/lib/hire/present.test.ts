import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PublicProfile } from "@/lib/types/identity";
import {
  hireActionsHeading,
  hireAudience,
  hireDirectoryCountLine,
  hireIndexCountLine,
  hireInviteLine,
  hireInviteMessage,
  hireLandingFacts,
  hireMemberListing,
  hireMissingLine,
  hireSearchAudience,
  tradeIconKey,
  whatsappShareHref,
} from "@/lib/hire/present";
import { buildHireIndex, toHirePerson } from "@/lib/hire/taxonomy";

const live = (n: number) => `3f2b8c1e-7d4a-4f6b-9a1c-2e5d8f0b7c${String(n).padStart(2, "0")}`;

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
    city: "Pune",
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
    preferredRoles: [],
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

describe("count lines", () => {
  it("states a live count and never a zero or an unknown", () => {
    assert.equal(hireIndexCountLine(12), "12 live passports list a trade and a city.");
    assert.equal(hireIndexCountLine(1), "1 live passport lists a trade and a city.");
    assert.equal(hireIndexCountLine(1234), "1,234 live passports list a trade and a city.");
    assert.equal(hireIndexCountLine(0), null);
    assert.equal(hireIndexCountLine(null), null);
    assert.equal(hireIndexCountLine(Number.NaN), null);
    assert.equal(hireIndexCountLine(1000, { atLeast: true }), "At least 1,000 live passports list a trade and a city.");
    assert.equal(hireIndexCountLine(0, { atLeast: true }), null);
    assert.equal(hireDirectoryCountLine(8), "8 live passports");
    assert.equal(hireDirectoryCountLine(0), null);
    assert.equal(hireDirectoryCountLine(undefined), null);
  });
});

describe("hireLandingFacts", () => {
  it("lists only facts with a count, in the colour each fact means", () => {
    assert.deepEqual(
      hireLandingFacts({ professionals: 1, gigWorkers: 3, demo: 2, identityVerified: 1, openToWork: 2 }),
      [
        { key: "professionals", label: "1 professional", tone: "neutral" },
        { key: "gig-workers", label: "3 gig workers", tone: "neutral" },
        { key: "open", label: "2 open to work", tone: "brand" },
        { key: "verified", label: "1 verified identity", tone: "verified" },
        { key: "demo", label: "2 sample records, not counted", tone: "demo" },
      ],
    );
  });
  it("prints nothing for zeros and never more checks than live people", () => {
    assert.deepEqual(hireLandingFacts({ professionals: 0, gigWorkers: 0, demo: 0, identityVerified: 0, openToWork: 0 }), []);
    assert.deepEqual(
      hireLandingFacts({ professionals: 0, gigWorkers: 0, demo: 1, identityVerified: 4, openToWork: 4 }),
      [{ key: "demo", label: "1 sample record, not counted", tone: "demo" }],
    );
    assert.deepEqual(
      hireLandingFacts({ professionals: 2, gigWorkers: 0, demo: 0, identityVerified: 9, openToWork: 0 }).map((fact) => fact.label),
      ["2 professionals", "2 verified identities"],
    );
  });
});

describe("invites", () => {
  it("names the people of a trade in a sentence", () => {
    assert.equal(hireAudience({ label: "Welder", kind: "role" }), "welders");
    assert.equal(hireAudience({ label: "HSE officer", kind: "role" }), "HSE officers");
    assert.equal(hireAudience({ label: "Structural welding", kind: "skill" }), "Structural welding specialists");
    assert.equal(hireAudience({ label: "Revit", kind: "skill" }), "Revit specialists");
    assert.equal(hireAudience({ label: "Project controls", kind: "role" }), "Project controls specialists");
    assert.equal(hireAudience(null), null);
  });
  it("writes the invite card line and message without claiming anything", () => {
    assert.equal(
      hireInviteLine("welders", "Pune"),
      "Know welders in Pune who are not on IDENTITI yet? Send them an invite to make a free work passport.",
    );
    assert.equal(
      hireInviteLine(null, null),
      "Know people who should be listed here? Send them an invite to make a free work passport.",
    );
    assert.equal(
      hireInviteMessage({ audience: "welders", city: "Pune", url: "https://example.test/onboarding", productName: "Tatva IDENTITI" }),
      "Make your free work passport on Tatva IDENTITI, so people hiring welders in Pune can find your work: https://example.test/onboarding",
    );
    assert.equal(
      hireInviteMessage({ audience: null, city: null, url: "https://example.test/onboarding", productName: "Tatva IDENTITI" }),
      "Make your free work passport on Tatva IDENTITI, so people hiring can find your work: https://example.test/onboarding",
    );
  });
  it("reads who a search wants from the trade that answered, or from plain person words", () => {
    const welder = { slug: "welder", label: "Welder", kind: "role" as const, curated: true };
    assert.equal(hireSearchAudience({ trades: [{ trade: welder, exact: true, real: 2 }], tradeLabel: "Welder" }), "welders");
    assert.equal(hireSearchAudience({ trades: [], tradeLabel: "Boilermaker" }), "boilermakers");
    assert.equal(hireSearchAudience({ trades: [], tradeLabel: "Electricians" }), "electricians");
    assert.equal(hireSearchAudience({ trades: [], tradeLabel: "Shuttering foreman" }), "shuttering foremen");
    // A fragment or an activity is not a person, so the band speaks generally.
    assert.equal(hireSearchAudience({ trades: [{ trade: welder, exact: false, real: 2 }], tradeLabel: "Weld" }), null);
    assert.equal(hireSearchAudience({ trades: [], tradeLabel: "Waterproofing" }), null);
    assert.equal(hireSearchAudience({ trades: [], tradeLabel: null }), null);
    assert.equal(hireSearchAudience(null), null);
  });
  it("heads the action band with what is known", () => {
    assert.equal(hireActionsHeading("welders", "Pune"), "Need welders in Pune?");
    assert.equal(hireActionsHeading("welders", null), "Need welders?");
    assert.equal(hireActionsHeading(null, "Pune"), "Hiring in Pune?");
    assert.equal(hireActionsHeading(null, null), "Not finding the right person?");
  });
  it("encodes the whole message for WhatsApp", () => {
    assert.equal(whatsappShareHref("Hi & bye: https://a.test/?x=1"), "https://wa.me/?text=Hi%20%26%20bye%3A%20https%3A%2F%2Fa.test%2F%3Fx%3D1");
  });
});

describe("hireMemberListing", () => {
  const people = [
    toHirePerson(profile(live(1), { preferredRoles: ["Welder"] }), ["Structural welding"]),
    toHirePerson(profile(live(2), { preferredRoles: [] })),
    toHirePerson(profile(live(3), { preferredRoles: ["Mason"], locationVisibleTo: "connections" })),
    toHirePerson(profile(live(4), { preferredRoles: [], city: null })),
  ];
  const index = buildHireIndex(people, ["Structural welding"]);
  const base = { people, index, catalogueSkills: ["Structural welding"], complete: true };

  it("lists the pages a member is on, as the public sees the passport", () => {
    assert.deepEqual(hireMemberListing({ ...base, profileId: live(1) }), {
      state: "listed",
      pages: [
        { href: "/hire/structural-welding/pune", title: "Structural welding in Pune" },
        { href: "/hire/welder/pune", title: "Welders in Pune" },
      ],
    });
  });
  it("says what is missing, and treats a city hidden from the public as missing", () => {
    assert.deepEqual(hireMemberListing({ ...base, profileId: live(2) }), { state: "not-listed", missing: ["trade"] });
    assert.deepEqual(hireMemberListing({ ...base, profileId: live(3) }), { state: "not-listed", missing: ["city"] });
    assert.deepEqual(hireMemberListing({ ...base, profileId: live(4) }), { state: "not-listed", missing: ["trade", "city"] });
  });
  it("never says not listed when the scan could not see everyone", () => {
    assert.deepEqual(hireMemberListing({ ...base, profileId: live(9) }), { state: "not-listed", missing: [] });
    assert.deepEqual(hireMemberListing({ ...base, profileId: live(9), complete: false }), { state: "unknown" });
    assert.deepEqual(hireMemberListing({ ...base, profileId: null }), { state: "unknown" });
  });
  it("words what to add", () => {
    assert.match(hireMissingLine(["trade", "city"]), /trade .* and a city that everyone can see/);
    assert.match(hireMissingLine(["trade"]), /^Add a trade/);
    assert.match(hireMissingLine(["city"]), /^Add a city/);
    assert.match(hireMissingLine([]), /^Only public passports/);
  });
});

describe("tradeIconKey", () => {
  it("picks a mark from the label's words and falls back to a plain one", () => {
    assert.equal(tradeIconKey("Structural welding"), "weld");
    assert.equal(tradeIconKey("Electrical supervisor"), "electrical");
    assert.equal(tradeIconKey("Plumber"), "plumbing");
    assert.equal(tradeIconKey("Site carpentry"), "carpentry");
    assert.equal(tradeIconKey("Bar bending schedule"), "masonry");
    assert.equal(tradeIconKey("Tile fixer"), "masonry");
    assert.equal(tradeIconKey("Interiors director"), "interiors");
    assert.equal(tradeIconKey("Revit"), "design");
    assert.equal(tradeIconKey("HSE officer"), "safety");
    assert.equal(tradeIconKey("Site engineer"), "engineering");
    assert.equal(tradeIconKey("Project controls"), "supervision");
    assert.equal(tradeIconKey("Talent acquisition"), "general");
  });
});
