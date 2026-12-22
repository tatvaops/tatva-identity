import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PublicProfile } from "@/lib/types/identity";
import {
  HIRE_QUERY_MAX,
  canonicalCitySlug,
  hasHireSearch,
  hireDirectoryHref,
  hireSearchHeading,
  hireSearchHref,
  hireSearchLine,
  hireSearchOptions,
  matchHireCities,
  matchHireTrades,
  parseHireSearch,
  readHireQueryParam,
  searchHireIndex,
  topHirePairs,
  tradeMatch,
  tradeStem,
  tradeStems,
} from "@/lib/hire/search";
import { buildHireIndex, toHirePerson, type HireIndex } from "@/lib/hire/taxonomy";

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

/**
 * Pune: 2 live welders, 1 live electrician, 1 demonstration carpenter.
 * Mumbai: 1 live welder. Bengaluru (written "Bangalore" by one member): 1 live
 * person with the catalogue skill Structural welding, 1 demonstration HSE officer.
 */
function fixture(): HireIndex {
  const people = [
    toHirePerson(profile(live(1), { preferredRoles: ["Welder"] })),
    toHirePerson(profile(live(2), { preferredRoles: ["welder"] })),
    toHirePerson(profile(live(3), { preferredRoles: ["Electrician"] })),
    toHirePerson(profile(demo(1), { preferredRoles: ["Carpenter"] })),
    toHirePerson(profile(live(4), { city: "Mumbai", preferredRoles: ["Welder"] })),
    toHirePerson(profile(live(5), { city: "Bangalore" }), ["Structural welding"]),
    toHirePerson(profile(demo(2), { city: "Bengaluru", preferredRoles: ["HSE officer"] })),
  ];
  return buildHireIndex(people, ["Structural welding"]);
}

describe("query parameters", () => {
  it("reads the first value, collapses spaces and caps the length", () => {
    assert.equal(readHireQueryParam(["  welder  ", "plumber"]), "welder");
    assert.equal(readHireQueryParam("site \n\t engineer"), "site engineer");
    assert.equal(readHireQueryParam(undefined), "");
    assert.equal(readHireQueryParam(42), "");
    assert.equal(readHireQueryParam("x".repeat(200)).length, HIRE_QUERY_MAX);
  });
  it("knows when a search was asked", () => {
    assert.equal(hasHireSearch(parseHireSearch({ trade: " ", city: "" })), false);
    assert.equal(hasHireSearch(parseHireSearch({ city: "Pune" })), true);
    assert.deepEqual(parseHireSearch(null), { trade: "", city: "" });
  });
  it("builds /hire links and drops empty fields", () => {
    assert.equal(hireSearchHref({ trade: "Welder", city: "Pune" }), "/hire?trade=Welder&city=Pune");
    assert.equal(hireSearchHref({ trade: "Structural welding" }), "/hire?trade=Structural+welding");
    assert.equal(hireSearchHref({ trade: " ", city: null }), "/hire");
  });
});

describe("tradeStem", () => {
  it("brings the forms of a trade together", () => {
    const same = (words: string[]) => assert.equal(new Set(words.map(tradeStem)).size, 1, words.join(", "));
    same(["welder", "welders", "welding", "Welding"]);
    same(["electrician", "electricians", "electrical", "electricity"]);
    same(["plumber", "plumbing"]);
    same(["carpenter", "carpentry", "carpenters"]);
    same(["mason", "masonry", "masons"]);
    same(["painter", "painting"]);
    same(["tiler", "tiling", "tile", "tiles"]);
    same(["fabricator", "fabrication"]);
    same(["supervisor", "supervision"]);
    same(["architect", "architecture", "architects"]);
    same(["contractor", "contracting"]);
    same(["glazier", "glazing"]);
    same(["installer", "installation"]);
  });
  it("does not cut short words or words that only look like a suffix", () => {
    assert.equal(tradeStem("floor"), "floor");
    assert.equal(tradeStem("flooring"), "floor");
    assert.equal(tradeStem("HSE"), "hse");
    assert.equal(tradeStem("hvac"), "hvac");
    assert.equal(tradeStem("glass"), "glass");
  });
  it("drops filler words", () => {
    assert.deepEqual(tradeStems("Need a welder urgently"), ["weld"]);
    assert.deepEqual(tradeStems("Plumbing work"), ["plumb"]);
    assert.deepEqual(tradeStems("Tiles & marble"), ["til", "marbl"]);
  });
});

describe("tradeMatch", () => {
  it("is exact when both sides name the same trade", () => {
    assert.equal(tradeMatch("welder", "Welders"), "exact");
    assert.equal(tradeMatch("site engineer", "Site engineering"), "exact");
    assert.equal(tradeMatch("electrician", "Electrical"), "exact");
  });
  it("is partial when one side's words are all in the other", () => {
    assert.equal(tradeMatch("welder", "Structural welding"), "partial");
    assert.equal(tradeMatch("structural welder", "Welder"), "partial");
    assert.equal(tradeMatch("electrician", "Electrical supervision"), "partial");
  });
  it("does not match unrelated trades or short fragments", () => {
    assert.equal(tradeMatch("welder", "Electrician"), null);
    assert.equal(tradeMatch("car", "Carpenter"), null);
    assert.equal(tradeMatch("need", "Welder"), null);
    assert.equal(tradeMatch("", "Welder"), null);
  });
});

describe("matchHireTrades and matchHireCities", () => {
  const index = fixture();
  it("puts exact trades first, then by live people", () => {
    const found = matchHireTrades(index, "welders");
    assert.deepEqual(
      found.map((match) => [match.trade.label, match.exact, match.real]),
      [
        ["Welder", true, 3],
        ["Structural welding", false, 1],
      ],
    );
    assert.deepEqual(matchHireTrades(index, "plumber"), []);
    assert.deepEqual(matchHireTrades(index, "   "), []);
  });
  it("finds a city by its former name, both spellings, and by its start", () => {
    assert.equal(canonicalCitySlug("bangalore"), "bengaluru");
    assert.deepEqual(
      matchHireCities(index, "Bengaluru").map((city) => city.label),
      ["Bangalore", "Bengaluru"],
    );
    assert.deepEqual(matchHireCities(index, "pune, Maharashtra").map((city) => city.slug), ["pune"]);
    assert.deepEqual(matchHireCities(index, "Pune 411001").map((city) => city.slug), ["pune"]);
    assert.deepEqual(matchHireCities(index, "mum").map((city) => city.slug), ["mumbai"]);
    assert.deepEqual(matchHireCities(index, "mu"), []);
    assert.deepEqual(matchHireCities(index, "Nagpur"), []);
  });
});

describe("searchHireIndex", () => {
  const index = fixture();

  it("answers a trade and a city with the live pages, best first", () => {
    const result = searchHireIndex(index, { trade: "welder", city: "pune" });
    assert.equal(result.tradeLabel, "Welder");
    assert.equal(result.cityLabel, "Pune");
    assert.deepEqual(
      result.live.map((pair) => [pair.title, pair.real, pair.href]),
      [["Welders in Pune", 2, "/hire/welder/pune"]],
    );
    assert.deepEqual(result.samples, []);
    assert.deepEqual(result.elsewhere, []);
    assert.deepEqual(result.inCity, []);
    assert.equal(hireSearchHeading(result), "Welder in Pune");
    assert.equal(hireSearchLine(result), null);
  });

  it("says plainly when a pair has no live member and offers only live alternatives", () => {
    const result = searchHireIndex(index, { trade: "carpenter", city: "Pune" });
    assert.deepEqual(result.live, []);
    assert.deepEqual(
      result.samples.map((pair) => [pair.title, pair.real, pair.demo]),
      [["Carpenters in Pune", 0, 1]],
    );
    assert.deepEqual(
      result.inCity.map((pair) => [pair.title, pair.real]),
      [
        ["Welders in Pune", 2],
        ["Electricians in Pune", 1],
      ],
    );
    assert.deepEqual(result.elsewhere, []);
    assert.equal(hireSearchLine(result), "No live passport lists “Carpenter” in Pune yet.");
  });

  it("offers the same trade in other cities when the city has none", () => {
    const result = searchHireIndex(index, { trade: "Electrician", city: "Mumbai" });
    assert.deepEqual(
      result.elsewhere.map((pair) => pair.title),
      ["Electricians in Pune"],
    );
    assert.deepEqual(
      result.inCity.map((pair) => pair.title),
      ["Welders in Mumbai"],
    );
  });

  it("says when no passport lists the trade or the city at all", () => {
    const plumber = searchHireIndex(index, { trade: "plumber", city: "Pune" });
    assert.equal(hireSearchLine(plumber), "No public passport lists “Plumber” as a trade yet.");
    // Live pages only: the demonstration carpenter page in Pune is not offered as an alternative.
    assert.deepEqual(
      plumber.inCity.map((pair) => pair.title),
      ["Welders in Pune", "Electricians in Pune"],
    );
    const nagpur = searchHireIndex(index, { trade: "welder", city: "nagpur" });
    assert.equal(hireSearchLine(nagpur), "No public passport gives Nagpur as its city yet.");
    assert.deepEqual(
      nagpur.elsewhere.map((pair) => pair.title),
      ["Welders in Pune", "Welders in Mumbai", "Structural welding in Bangalore"],
    );
    const both = searchHireIndex(index, { trade: "plumber", city: "Nagpur" });
    assert.equal(hireSearchLine(both), "No public passport lists “Plumber” as a trade or gives Nagpur as its city yet.");
    assert.equal(
      hireSearchLine(both, { incomplete: true }),
      "No public passport that loaded lists “Plumber” as a trade or gives Nagpur as its city yet.",
    );
  });

  it("lists every city for a trade, live pages apart from samples", () => {
    const result = searchHireIndex(index, { trade: "hse officer", city: "" });
    assert.equal(hireSearchHeading(result), "HSE officer by city");
    assert.deepEqual(result.live, []);
    assert.deepEqual(
      result.samples.map((pair) => pair.title),
      ["HSE officers in Bengaluru"],
    );
    assert.equal(hireSearchLine(result), "No live passport lists “HSE officer” yet.");
  });

  it("lists every trade for a city, across both spellings of its name", () => {
    const result = searchHireIndex(index, { trade: "", city: "bangalore" });
    assert.equal(hireSearchHeading(result), "Trades in Bangalore");
    assert.deepEqual(
      result.live.map((pair) => pair.title),
      ["Structural welding in Bangalore"],
    );
    assert.deepEqual(
      result.samples.map((pair) => pair.title),
      ["HSE officers in Bengaluru"],
    );
  });

  it("never prints text that is not a plain label", () => {
    const result = searchHireIndex(index, { trade: "call 98765 43210 now", city: "www.example.com" });
    assert.equal(result.tradeLabel, null);
    assert.equal(result.cityLabel, null);
    assert.equal(hireSearchHeading(result), "That trade in that city");
    assert.equal(hireSearchLine(result), "No public passport lists that trade or gives that city yet.");
  });

  it("returns nothing for an empty query", () => {
    const result = searchHireIndex(index, { trade: "", city: "" });
    assert.deepEqual([result.live, result.samples, result.elsewhere, result.inCity], [[], [], [], []]);
    assert.equal(hireSearchLine(result), null);
  });
});

describe("topHirePairs, hireSearchOptions and hireDirectoryHref", () => {
  const index = fixture();
  it("suggests only trades and cities that live members list", () => {
    assert.deepEqual(hireSearchOptions(index), {
      trades: ["Welder", "Electrician", "Structural welding"],
      cities: ["Pune", "Bangalore", "Mumbai"],
    });
    assert.deepEqual(hireSearchOptions(index, 1), { trades: ["Welder"], cities: ["Pune"] });
  });
  it("lists the pages with the most live people, never sample-only pages", () => {
    assert.deepEqual(
      topHirePairs(index, 3).map((pair) => [pair.title, pair.real]),
      [
        ["Welders in Pune", 2],
        ["Electricians in Pune", 1],
        ["Structural welding in Bangalore", 1],
      ],
    );
    assert.ok(topHirePairs(index, 20).every((pair) => pair.real > 0));
  });
  it("searches the full directory with the same words", () => {
    const result = searchHireIndex(index, { trade: "welder", city: "Pune, Maharashtra" });
    assert.equal(hireDirectoryHref("/gig-workers", result), "/gig-workers?q=welder&city=Pune");
    // A former name that matched one city on record is passed in the spelling members use.
    const alias = searchHireIndex(index, { trade: "", city: "poona" });
    assert.equal(hireDirectoryHref("/professionals", alias), "/professionals?city=Pune");
    const unknown = searchHireIndex(index, { trade: "", city: "Nagpur, MH" });
    assert.equal(hireDirectoryHref("/professionals", unknown), "/professionals?city=Nagpur");
    assert.equal(hireDirectoryHref("/professionals", searchHireIndex(index, { trade: "", city: "" })), "/professionals");
  });
});
