import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  adminFilterHref,
  adminOrganisationPublicHref,
  adminPageCount,
  adminPageHref,
  adminPageRange,
  parseAdminCreateIntent,
  parseAdminListingState,
  parseAdminPage,
  parseAdminQuery,
  parseAdminSource,
  parseAdminVerifiedFilter,
  parseAdminVisibility,
  verificationQueueAscending,
} from "./admin-list";

describe("parseAdminPage", () => {
  it("defaults to page 1 for missing or malformed values", () => {
    assert.equal(parseAdminPage(undefined), 1);
    assert.equal(parseAdminPage(""), 1);
    assert.equal(parseAdminPage("abc"), 1);
    assert.equal(parseAdminPage("0"), 1);
    assert.equal(parseAdminPage("-3"), 1);
  });

  it("reads positive integers and the first of repeated params", () => {
    assert.equal(parseAdminPage("4"), 4);
    assert.equal(parseAdminPage(["2", "9"]), 2);
  });

  it("caps absurd page numbers", () => {
    assert.equal(parseAdminPage("999999999"), 10_000);
  });
});

describe("parseAdminQuery", () => {
  it("trims, takes the first value and bounds length", () => {
    assert.equal(parseAdminQuery(undefined), "");
    assert.equal(parseAdminQuery("  pune  "), "pune");
    assert.equal(parseAdminQuery(["a", "b"]), "a");
    assert.equal(parseAdminQuery("x".repeat(300)).length, 120);
  });
});

describe("parseAdminCreateIntent", () => {
  it("opens create panels for overview deep links", () => {
    assert.equal(parseAdminCreateIntent(undefined), false);
    assert.equal(parseAdminCreateIntent(""), false);
    assert.equal(parseAdminCreateIntent("1"), true);
    assert.equal(parseAdminCreateIntent("TRUE"), true);
    assert.equal(parseAdminCreateIntent("job", ["job", "1"]), true);
    assert.equal(parseAdminCreateIntent("gig", ["job", "1"]), false);
  });
});

describe("parseAdminVisibility", () => {
  it("accepts hidden and visible, otherwise all", () => {
    assert.equal(parseAdminVisibility(undefined), "all");
    assert.equal(parseAdminVisibility("hidden"), "hidden");
    assert.equal(parseAdminVisibility("VISIBLE"), "visible");
    assert.equal(parseAdminVisibility("nope"), "all");
  });
});

describe("parseAdminListingState", () => {
  it("accepts open, closed and taken_down", () => {
    assert.equal(parseAdminListingState(undefined), "all");
    assert.equal(parseAdminListingState("open"), "open");
    assert.equal(parseAdminListingState("CLOSED"), "closed");
    assert.equal(parseAdminListingState("taken_down"), "taken_down");
    assert.equal(parseAdminListingState("hidden"), "all");
  });
});

describe("parseAdminVerifiedFilter", () => {
  it("accepts yes and no, otherwise all", () => {
    assert.equal(parseAdminVerifiedFilter(undefined), "all");
    assert.equal(parseAdminVerifiedFilter("yes"), "yes");
    assert.equal(parseAdminVerifiedFilter("TRUE"), "yes");
    assert.equal(parseAdminVerifiedFilter("no"), "no");
    assert.equal(parseAdminVerifiedFilter("0"), "no");
    assert.equal(parseAdminVerifiedFilter("maybe"), "all");
  });
});

describe("parseAdminSource", () => {
  it("accepts live and demo, otherwise all", () => {
    assert.equal(parseAdminSource(undefined), "all");
    assert.equal(parseAdminSource("live"), "live");
    assert.equal(parseAdminSource("DEMO"), "demo");
    assert.equal(parseAdminSource("seed"), "all");
  });
});

describe("adminFilterHref", () => {
  it("keeps set filters and drops empties", () => {
    assert.equal(adminFilterHref("/admin/people", { q: "ananya", source: "live" }), "/admin/people?q=ananya&source=live");
    assert.equal(adminFilterHref("/admin/people", { q: "", visibility: undefined }), "/admin/people");
  });
});

describe("adminPageRange", () => {
  it("returns an inclusive range for a 1-based page", () => {
    assert.deepEqual(adminPageRange(1, 24), { from: 0, to: 23 });
    assert.deepEqual(adminPageRange(3, 24), { from: 48, to: 71 });
  });

  it("treats invalid pages as page 1", () => {
    assert.deepEqual(adminPageRange(0, 10), { from: 0, to: 9 });
    assert.deepEqual(adminPageRange(Number.NaN, 10), { from: 0, to: 9 });
  });
});

describe("adminPageCount", () => {
  it("always has at least one page", () => {
    assert.equal(adminPageCount(0, 24), 1);
    assert.equal(adminPageCount(24, 24), 1);
    assert.equal(adminPageCount(25, 24), 2);
  });
});

describe("adminPageHref", () => {
  it("keeps other params and drops empty ones", () => {
    assert.equal(
      adminPageHref("/admin/opportunities", { q: "mason", jobs: "2", gigs: "" }, "gigs", 3),
      "/admin/opportunities?q=mason&jobs=2&gigs=3",
    );
  });

  it("drops the page param on page 1", () => {
    assert.equal(adminPageHref("/admin/people", { q: "", page: "4" }, "page", 1), "/admin/people");
    assert.equal(adminPageHref("/admin/people", { q: "a b" }, "page", 1), "/admin/people?q=a+b");
  });
});

describe("verificationQueueAscending", () => {
  it("works the pending queue oldest-first and history newest-first", () => {
    assert.equal(verificationQueueAscending("pending"), true);
    assert.equal(verificationQueueAscending("approved"), false);
    assert.equal(verificationQueueAscending("declined"), false);
  });
});

describe("adminOrganisationPublicHref", () => {
  it("maps passport kinds to stable public URLs", () => {
    assert.equal(adminOrganisationPublicHref("service_brand", "acme"), "/service-brands/acme");
    assert.equal(adminOrganisationPublicHref("product_brand", "acme"), "/product-brands/acme");
    assert.equal(adminOrganisationPublicHref("other", "acme"), "/companies/acme");
    assert.equal(adminOrganisationPublicHref(null, "acme"), "/companies/acme");
    assert.equal(adminOrganisationPublicHref("unexpected", "acme"), "/companies/acme");
  });
});
