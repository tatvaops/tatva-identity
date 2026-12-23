import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  alertDraftFromBoard,
  alertDraftFromGig,
  alertDraftFromJob,
  alertDraftFromMember,
  alertInviteLine,
  alertKeywordStems,
  alertKeywordText,
  alertLabel,
  alertMatchesListing,
  alertNormalize,
  alertPlaceNorm,
  alertSaveErrorMessage,
  alertScopeLabel,
  alertSearchKey,
  alertStartLabel,
  checkAlertKeyword,
  checkAlertPlace,
  findSameAlert,
  parseOpeningAlertInput,
  type AlertListing,
  type OpeningAlertKeys,
} from "@/lib/domain/opening-alerts";

function keys(input: { kind?: "job" | "gig" | "any"; keyword?: string | null; place?: string | null; employmentType?: string | null }): OpeningAlertKeys {
  const parsed = parseOpeningAlertInput({ kind: input.kind ?? "any", ...input });
  assert.equal(parsed.ok, true, parsed.ok ? "" : parsed.error);
  return (parsed as { ok: true; value: OpeningAlertKeys }).value;
}

function job(overrides: Partial<Extract<AlertListing, { kind: "job" }>> = {}): AlertListing {
  return { kind: "job", title: "Opening", skills: [], city: null, locality: null, employmentType: "contract", ...overrides };
}

function gig(overrides: Partial<Extract<AlertListing, { kind: "gig" }>> = {}): AlertListing {
  return { kind: "gig", title: "Opening", trade: null, siteName: null, ...overrides };
}

describe("opening alerts: words", () => {
  it("reads only English letters and numbers, with & as and", () => {
    assert.equal(alertNormalize("  Carpenter & Polisher "), "carpenter and polisher");
    assert.equal(alertNormalize("बढ़ई, Pune"), "pune");
    assert.equal(alertNormalize("Auto-CAD/Revit"), "auto cad revit");
    assert.equal(alertNormalize(null), "");
  });

  it("keeps the key words as trade stems, without filler, in a fixed order", () => {
    assert.deepEqual(alertKeywordStems("Shuttering carpenter"), ["carpent", "shutter"]);
    assert.deepEqual(alertKeywordStems("Carpenter jobs needed urgently"), ["carpent"]);
    assert.deepEqual(alertKeywordStems("Electrician / Wireman"), ["electric", "wire"]);
    assert.deepEqual(alertKeywordStems("Carpentry work"), ["carpent"]);
    assert.deepEqual(alertKeywordStems("AC technician"), ["ac", "technic"]);
  });

  it("reads renamed cities by their current name and keeps Navi Mumbai whole", () => {
    assert.equal(alertPlaceNorm("Bangalore"), "bengaluru");
    assert.equal(alertPlaceNorm("Vashi, Navi Mumbai"), "vashi navimumbai");
    assert.equal(alertPlaceNorm("Kharadi, Pune 411014"), "kharadi pune 411014");
    assert.equal(alertPlaceNorm("  "), "");
  });

  it("adds the trade word a stem cannot reach to an opening's text", () => {
    assert.equal(alertKeywordText("Floor Tiling"), " floor tiling tile ");
    assert.equal(alertKeywordText("Steel fixers"), " steel fixers fix ");
    assert.equal(alertKeywordText(""), "  ");
  });
});

describe("opening alerts: matching", () => {
  it("finds a trade's work: Carpenter, Electrician, Plumber and Tiler", () => {
    assert.equal(alertMatchesListing(keys({ keyword: "Carpenter" }), job({ title: "Carpentry supervisor" })), true);
    assert.equal(alertMatchesListing(keys({ keyword: "Carpentry" }), gig({ trade: "Carpenter" })), true);
    assert.equal(alertMatchesListing(keys({ keyword: "Electrician" }), job({ skills: ["Electrical works"] })), true);
    assert.equal(alertMatchesListing(keys({ keyword: "Plumber" }), gig({ title: "Plumbing for 40 flats" })), true);
    assert.equal(alertMatchesListing(keys({ keyword: "Tiler" }), gig({ trade: "Floor tiling" })), true);
    assert.equal(alertMatchesListing(keys({ keyword: "Tiling" }), gig({ title: "Tilers needed" })), true);
    assert.equal(alertMatchesListing(keys({ keyword: "Steel fixer" }), gig({ trade: "Steel fixing" })), true);
  });

  it("does not stretch a word to a different trade", () => {
    assert.equal(alertMatchesListing(keys({ keyword: "Electrician" }), job({ title: "Electronics assembler" })), false);
    assert.equal(alertMatchesListing(keys({ keyword: "Plaster" }), job({ title: "Plastic moulding operator" })), false);
    assert.equal(alertMatchesListing(keys({ keyword: "AC technician" }), job({ title: "Accounts technician" })), false);
    assert.equal(alertMatchesListing(keys({ keyword: "Shuttering carpenter" }), job({ title: "Carpenter" })), false);
  });

  it("finds the city inside a site address, and never Mumbai inside Navi Mumbai", () => {
    const pune = keys({ keyword: "Carpenter", place: "Pune" });
    assert.equal(alertMatchesListing(pune, gig({ trade: "Carpentry", siteName: "Skyline Towers, Kharadi, Pune 411014" })), true);
    assert.equal(alertMatchesListing(pune, gig({ trade: "Carpentry", siteName: "Punekar Builders yard" })), false);
    assert.equal(alertMatchesListing(pune, job({ title: "Carpenter", city: "Pune", locality: "Kharadi" })), true);
    const mumbai = keys({ place: "Mumbai" });
    assert.equal(alertMatchesListing(mumbai, job({ city: "Navi Mumbai", locality: "Vashi" })), false);
    assert.equal(alertMatchesListing(mumbai, job({ city: "Bombay" })), true);
    assert.equal(alertMatchesListing(keys({ place: "Navi Mumbai" }), gig({ siteName: "Sector 15, Navi Mumbai" })), true);
  });

  it("keeps to the kind and job type the member chose", () => {
    const gigsOnly = keys({ kind: "gig", keyword: "Carpenter" });
    assert.equal(alertMatchesListing(gigsOnly, job({ title: "Carpenter" })), false);
    assert.equal(alertMatchesListing(gigsOnly, gig({ trade: "Carpenter" })), true);
    const contract = keys({ kind: "job", keyword: "Carpenter", employmentType: "contract" });
    assert.equal(alertMatchesListing(contract, job({ title: "Carpenter", employmentType: "contract" })), true);
    assert.equal(alertMatchesListing(contract, job({ title: "Carpenter", employmentType: "permanent" })), false);
  });
});

describe("opening alerts: what a member types", () => {
  it("refuses links, long text and too many key words", () => {
    assert.equal(checkAlertKeyword("www.example.com").ok, false);
    assert.equal(checkAlertKeyword("call me at me@x.in").ok, false);
    assert.equal(checkAlertKeyword("one two three four five six seven").ok, false);
    assert.equal(checkAlertKeyword("Carpenter mason painter welder").ok, true);
    assert.equal(checkAlertKeyword("Carpenter mason painter welder plumber").ok, false);
    assert.equal(checkAlertKeyword("Carpenter 98765 43210").ok, false);
    assert.equal(checkAlertKeyword("Jobs needed").ok, false);
    assert.equal(checkAlertKeyword("बढ़ई").ok, false);
    assert.equal(checkAlertPlace("https://maps.example.com").ok, false);
    assert.deepEqual(checkAlertPlace(" Kharadi,  Pune "), { ok: true, value: { place: "Kharadi, Pune", placeNorm: "kharadi pune" } });
  });

  it("needs the work or a place, and keeps a job type only for jobs", () => {
    assert.equal(parseOpeningAlertInput({ kind: "gig", keyword: "", place: " " }).ok, false);
    assert.equal(parseOpeningAlertInput({ kind: "both", keyword: "Carpenter" }).ok, false);
    const gigAlert = keys({ kind: "gig", keyword: "Carpenter", employmentType: "contract" });
    assert.equal(gigAlert.employmentType, null);
    const placeOnly = keys({ kind: "job", place: "Pune" });
    assert.deepEqual(placeOnly.keywordStems, []);
    assert.equal(placeOnly.keyword, null);
  });

  it("labels an alert in the member's own words", () => {
    assert.equal(alertLabel({ kind: "gig", keyword: "Carpenter", place: "Pune" }), "Carpenter in Pune");
    assert.equal(alertLabel({ kind: "any", keyword: "Carpenter", place: null }), "Carpenter");
    assert.equal(alertLabel({ kind: "gig", keyword: null, place: "Pune" }), "Gigs in Pune");
    assert.equal(alertLabel({ kind: "any", keyword: null, place: "Pune" }), "Openings in Pune");
    assert.equal(alertScopeLabel({ kind: "job", employmentType: "part_time" }), "Jobs · Part time");
    assert.equal(alertScopeLabel({ kind: "any", employmentType: null }), "Gigs and jobs");
  });

  it("offers an alert in the member's own words", () => {
    assert.equal(alertInviteLine({ kind: "gig", keyword: "Carpenter", place: "Pune" }, "gig"), "Get alerts for new Carpenter gigs in Pune");
    assert.equal(alertInviteLine({ kind: "job", keyword: "Site engineer", place: null }, "job"), "Get alerts for new Site engineer jobs");
    assert.equal(alertInviteLine({ kind: "any", keyword: null, place: "Pune" }, "any"), "Get alerts for new jobs and gigs in Pune");
    assert.equal(alertInviteLine(null, "gig"), "Get alerts for new gigs that match your work");
    assert.equal(alertStartLabel({ kind: "gig", keyword: "Carpenter", place: "Pune" }), "Alert me about Carpenter gigs in Pune");
    assert.equal(alertStartLabel({ kind: "any", keyword: "Electrician", place: null }), "Alert me about Electrician jobs and gigs");
    assert.equal(alertStartLabel({ kind: "any", keyword: "Site engineer", place: "Pune" }, { trade: true }), "Alert me about site engineer jobs and gigs in Pune");
    assert.equal(alertStartLabel({ kind: "gig", keyword: "MEP engineer", place: null }, { trade: true }), "Alert me about MEP engineer gigs");
    assert.equal(alertStartLabel({ kind: "any", keyword: "AutoCAD draughtsman", place: null }, { trade: true }), "Alert me about AutoCAD draughtsman jobs and gigs");
    assert.equal(alertStartLabel({ kind: "any", keyword: "Revit", place: "Pune" }), "Alert me about Revit jobs and gigs in Pune");
  });

  it("treats the same search typed differently as the same alert", () => {
    const saved = [{ id: "a", ...keys({ kind: "gig", keyword: "carpenter shuttering", place: "pune" }) }];
    assert.equal(findSameAlert(saved, { kind: "gig", keyword: "Shuttering Carpenter", place: "Poona", employmentType: null })?.id, "a");
    assert.equal(findSameAlert(saved, { kind: "job", keyword: "Shuttering Carpenter", place: "Pune", employmentType: null }), null);
    assert.equal(alertSearchKey(saved[0]), "gig|carpent shutter|pune|");
  });

  it("explains a refused save without database words", () => {
    assert.equal(alertSaveErrorMessage({ code: "23505", message: "duplicate key value" }), "You already have this alert.");
    assert.equal(
      alertSaveErrorMessage({ code: "P0001", message: "opening_alerts_limit", hint: "opening_alerts_limit" }),
      "You can keep up to 5 alerts. Delete one to add another.",
    );
    assert.equal(alertSaveErrorMessage({ code: "42501", message: "permission denied" }), null);
  });
});

describe("opening alerts: suggestions", () => {
  it("turns board filters into an alert", () => {
    assert.deepEqual(alertDraftFromBoard({ kind: "job", query: "Site engineer", city: "Pune", employmentType: "contract" }), {
      kind: "job",
      keyword: "Site engineer",
      place: "Pune",
      employmentType: "contract",
    });
    assert.deepEqual(alertDraftFromBoard({ kind: "gig", trade: "Carpentry", query: "urgent", city: null }), {
      kind: "gig",
      keyword: "Carpentry",
      place: null,
      employmentType: null,
    });
    assert.equal(alertDraftFromBoard({ kind: "job", query: "http://x.co", city: "" }), null);
    assert.equal(alertDraftFromBoard({ kind: "gig" }), null);
  });

  it("suggests the member's trade in their city", () => {
    assert.deepEqual(alertDraftFromMember({ trades: ["Carpenter"], skills: ["Polishing"], city: "Pune" }, "gig"), {
      kind: "gig",
      keyword: "Carpenter",
      place: "Pune",
      employmentType: null,
    });
    assert.equal(alertDraftFromMember({ trades: [], skills: [], city: "Pune" }, "gig"), null);
  });

  it("suggests the next opening like a closed one", () => {
    assert.deepEqual(alertDraftFromJob({ title: "Senior carpenter for villa interiors", skills: ["Carpentry"], city: "Pune" }), {
      kind: "job",
      keyword: "Carpentry",
      place: "Pune",
      employmentType: null,
    });
    assert.deepEqual(alertDraftFromGig({ title: "Shuttering team", trade: "Shuttering carpentry", siteName: "Skyline Towers, Pune" }), {
      kind: "gig",
      keyword: "Shuttering carpentry",
      place: "Pune",
      employmentType: null,
    });
    assert.equal(alertDraftFromGig({ title: "Helpers", trade: null, siteName: "Skyline" })?.place, null);
  });
});
