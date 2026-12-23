import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  gigDurationText,
  gigFacts,
  jobFacts,
  keepTimesWhole,
  leadingFacts,
  openingFactValue,
  openingPosterable,
  pageToShowInstead,
  placeBesideName,
  seatsLeftText,
} from "./opening-facts";

describe("openingFactValue", () => {
  it("drops seed filler", () => {
    for (const filler of [
      "Next demonstration window",
      "Completed demo window",
      "Demonstration pay label",
      "Demonstration band",
      "Demonstration site 4",
      "Fictional yard",
      "placeholder",
      "Demo-net site",
    ]) {
      assert.equal(openingFactValue(filler), null, filler);
    }
  });

  it("drops blanks", () => {
    assert.equal(openingFactValue(null), null);
    assert.equal(openingFactValue(undefined), null);
    assert.equal(openingFactValue("   "), null);
  });

  it("keeps real values, trimmed and otherwise untouched", () => {
    assert.equal(openingFactValue("  ₹900 per day "), "₹900 per day");
    assert.equal(openingFactValue("Whitefield, Bengaluru"), "Whitefield, Bengaluru");
    assert.equal(openingFactValue("5-8 years"), "5-8 years");
    // "demo" inside a real word is not filler.
    assert.equal(openingFactValue("Demolition crew"), "Demolition crew");
  });
});

describe("keepTimesWhole", () => {
  it("ties a time to its am or pm and leaves other words alone", () => {
    assert.equal(keepTimesWhole("Night, 8 pm to 4 am"), "Night, 8\u00a0pm to 4\u00a0am");
    assert.equal(keepTimesWhole("8 a.m. to 4 P.M."), "8\u00a0a.m. to 4\u00a0P.M.");
    assert.equal(keepTimesWhole("8 amps"), "8 amps");
    assert.equal(keepTimesWhole("Day shift"), "Day shift");
  });
});

describe("gigDurationText", () => {
  it("reads the project value as a length, not a bare enum", () => {
    assert.equal(gigDurationText("project"), "Project length");
  });

  it("uses the posting form labels for known values", () => {
    assert.equal(gigDurationText("4_hours"), "4 hours");
    assert.equal(gigDurationText("1_shift"), "1 shift");
    assert.equal(gigDurationText("1_week"), "1 week");
  });

  it("humanises unknown values and drops blanks and filler", () => {
    assert.equal(gigDurationText("two_weeks"), "Two weeks");
    assert.equal(gigDurationText(""), null);
    assert.equal(gigDurationText(null), null);
    assert.equal(gigDurationText("demonstration_window"), null);
  });
});

describe("seatsLeftText", () => {
  it("counts seats and names a full gig", () => {
    assert.equal(seatsLeftText(3), "3 seats left");
    assert.equal(seatsLeftText(1), "1 seat left");
    assert.equal(seatsLeftText(0), "All seats filled");
    assert.equal(seatsLeftText(null), null);
  });
});

describe("jobFacts", () => {
  it("keeps real facts and hides filler", () => {
    assert.deepEqual(jobFacts({ city: "Pune", experienceLabel: "Demonstration band", salaryLabel: "₹6-8 LPA" }), {
      city: "Pune",
      experience: null,
      pay: "₹6-8 LPA",
    });
  });
});

describe("gigFacts", () => {
  const seed = {
    siteName: "Demonstration site 4",
    trade: "Carpentry",
    shiftLabel: "Day shift",
    payLabel: "Demonstration pay label",
    startLabel: "Next demonstration window",
    duration: "project",
    distanceKm: null,
    seats: 4,
  };

  it("hides filler on a seed gig and keeps what is real", () => {
    assert.deepEqual(gigFacts(seed), {
      site: null,
      trade: "Carpentry",
      shift: "Day shift",
      pay: null,
      start: null,
      duration: "Project length",
      distance: null,
      seats: "4 seats left",
      full: false,
    });
  });

  it("passes a real gig through", () => {
    const facts = gigFacts({ ...seed, siteName: "Hinjewadi Phase 2", payLabel: "₹1,100 per shift", startLabel: "Mon 21 Dec", distanceKm: 6, seats: 0 });
    assert.equal(facts.site, "Hinjewadi Phase 2");
    assert.equal(facts.pay, "₹1,100 per shift");
    assert.equal(facts.start, "Mon 21 Dec");
    assert.equal(facts.distance, "6 km");
    assert.equal(facts.seats, "All seats filled");
    assert.equal(facts.full, true);
  });

  it("keeps each typed time whole in the shift and start", () => {
    const facts = gigFacts({ ...seed, shiftLabel: "Night, 8 pm to 4 am", startLabel: "Tomorrow, 7 am" });
    assert.equal(facts.shift, "Night, 8\u00a0pm to 4\u00a0am");
    assert.equal(facts.start, "Tomorrow, 7\u00a0am");
  });
});

describe("leadingFacts", () => {
  it("keeps order, skips blanks and repeats, and stops at the limit", () => {
    assert.deepEqual(leadingFacts(["Carpentry", null, "carpentry", " ", "Day shift", "1 week", "3 seats left"]), [
      "Carpentry",
      "Day shift",
      "1 week",
    ]);
    assert.deepEqual(leadingFacts(["A", "B"], 1), ["A"]);
    assert.deepEqual(leadingFacts([]), []);
  });
});

describe("placeBesideName", () => {
  it("drops a place the organisation name already ends with", () => {
    assert.equal(placeBesideName("Demonstration studio 1 — Bengaluru", "Bengaluru"), null);
    assert.equal(placeBesideName("Acme Interiors, PUNE", " Pune "), null);
    assert.equal(placeBesideName("Acme (Navi Mumbai)", "Navi Mumbai"), "Navi Mumbai");
    assert.equal(placeBesideName("Acme Navi Mumbai", "Navi Mumbai"), null);
    assert.equal(placeBesideName("Pune", "Pune"), null);
  });

  it("keeps the place otherwise", () => {
    assert.equal(placeBesideName("Demonstration materials 30 — Facade", "Lucknow"), "Lucknow");
    assert.equal(placeBesideName("Bengaluru Build Co", "Bengaluru"), "Bengaluru");
    // Only a whole trailing word counts.
    assert.equal(placeBesideName("Studio Rampune", "Pune"), "Pune");
    // The same in Devanagari, where the letter before the place carries a vowel sign.
    assert.equal(placeBesideName("\u0936\u094d\u0930\u0940\u092a\u0941\u0923\u0947", "\u092a\u0941\u0923\u0947"), "\u092a\u0941\u0923\u0947");
    assert.equal(placeBesideName("\u0936\u094d\u0930\u0940 \u092a\u0941\u0923\u0947", "\u092a\u0941\u0923\u0947"), null);
    assert.equal(placeBesideName(null, "Kochi"), "Kochi");
    assert.equal(placeBesideName("", "Kochi"), "Kochi");
  });

  it("returns null when there is no place", () => {
    assert.equal(placeBesideName("Acme", null), null);
    assert.equal(placeBesideName("Acme", "  "), null);
  });
});

describe("pageToShowInstead", () => {
  it("leaves a page with rows, and page 1, alone", () => {
    assert.equal(pageToShowInstead({ page: 2, pageSize: 24, received: 11, total: 35 }), null);
    assert.equal(pageToShowInstead({ page: 1, pageSize: 24, received: 0, total: 0 }), null);
    assert.equal(pageToShowInstead({ page: 1, pageSize: 24, received: 0 }), null);
  });

  it("sends an empty later page to the last page that has rows", () => {
    assert.equal(pageToShowInstead({ page: 9, pageSize: 24, received: 0, total: 35 }), 2);
    assert.equal(pageToShowInstead({ page: 3, pageSize: 24, received: 0, total: 48 }), 2);
    assert.equal(pageToShowInstead({ page: 2, pageSize: 24, received: 0, total: 24 }), 1);
  });

  it("falls back to page 1 when nothing matches or the total is unknown or stale", () => {
    assert.equal(pageToShowInstead({ page: 4, pageSize: 24, received: 0, total: 0 }), 1);
    assert.equal(pageToShowInstead({ page: 4, pageSize: 24, received: 0 }), 1);
    assert.equal(pageToShowInstead({ page: 4, pageSize: 24, received: 0, total: null }), 1);
    // A total that claims this page has rows while it came back empty must not loop.
    assert.equal(pageToShowInstead({ page: 2, pageSize: 24, received: 0, total: 40 }), 1);
  });
});

describe("openingPosterable", () => {
  it("offers posters for an open listing with a drawable title and employer", () => {
    assert.equal(openingPosterable({ closedAt: null, title: "Site engineer" }, "Asha Interiors"), true);
    assert.equal(openingPosterable({ closedAt: null, seats: 3, title: "Tile fixer" }, "Asha Interiors"), true);
    assert.equal(openingPosterable({ closedAt: null, seats: null, title: "Tile fixer" }, "Asha Interiors"), true);
  });

  it("hides them for a closed listing and for a gig with no seats left", () => {
    assert.equal(openingPosterable({ closedAt: "2026-12-01T00:00:00Z", title: "Site engineer" }, "Asha Interiors"), false);
    assert.equal(openingPosterable({ closedAt: null, seats: 0, title: "Tile fixer" }, "Asha Interiors"), false);
  });

  it("hides them when the title or the employer name cannot be drawn", () => {
    assert.equal(openingPosterable({ closedAt: null, title: "Site engineer" }, "\u0936\u094d\u0930\u0940 \u0915\u0902\u0938\u094d\u091f\u094d\u0930\u0915\u094d\u0936\u0928"), false);
    assert.equal(openingPosterable({ closedAt: null, title: "\u091f\u093e\u0907\u0932" }, "Asha Interiors"), false);
    assert.equal(openingPosterable({ closedAt: null, title: "Site engineer" }, null), false);
    assert.equal(openingPosterable({ closedAt: null, title: "Site engineer" }, "  "), false);
  });
});
