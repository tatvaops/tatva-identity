import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PAGER_MAX_PAGE, listPageHref, pageCount, pagePastEnd, resultCountLabel } from "./page-count";

describe("listPageHref", () => {
  it("keeps the filters in use and leaves out the empty ones", () => {
    assert.equal(
      listPageHref("/companies", { q: "steel & glass", type: undefined, city: "" }, 3),
      "/companies?q=steel+%26+glass&page=3",
    );
  });

  it("gives the first page one address, with its filters", () => {
    assert.equal(listPageHref("/projects", { q: "villa", brand: "acme" }), "/projects?q=villa&brand=acme");
    assert.equal(listPageHref("/projects", { q: undefined }, 1), "/projects");
    assert.equal(listPageHref("/projects"), "/projects");
  });
});

describe("pageCount", () => {
  it("rounds the record count up to whole pages", () => {
    assert.equal(pageCount({ page: 1, total: 53, pageSize: 24 }), 3);
    assert.equal(pageCount({ page: 1, total: 48, pageSize: 24 }), 2);
    assert.equal(pageCount({ page: 1, total: 49, pageSize: 24 }), 3);
    assert.equal(pageCount({ page: 1, total: 1, pageSize: 24 }), 1);
  });

  it("is one page for an empty list", () => {
    assert.equal(pageCount({ page: 1, total: 0, pageSize: 24 }), 1);
  });

  it("is unknown without a record count or a usable page size", () => {
    assert.equal(pageCount({ page: 2, pageSize: 24 }), null);
    assert.equal(pageCount({ page: 2, total: null, pageSize: 24 }), null);
    assert.equal(pageCount({ page: 2, total: 53 }), null);
    assert.equal(pageCount({ page: 2, total: 53, pageSize: 0 }), null);
    assert.equal(pageCount({ page: 2, total: Number.NaN, pageSize: 24 }), null);
    assert.equal(pageCount({ page: 2, total: -1, pageSize: 24 }), null);
  });

  it("never reads lower than the page on screen", () => {
    assert.equal(pageCount({ page: 4, total: 53, pageSize: 24 }), 4);
  });

  it("stops at the last page a visitor can open", () => {
    assert.equal(pageCount({ page: 1, total: 1_000_000, pageSize: 24 }), PAGER_MAX_PAGE);
    assert.equal(pageCount({ page: 1, total: 100, pageSize: 10, maxPage: 4 }), 4);
  });
});

describe("pagePastEnd", () => {
  it("is true only when the page starts after the last record", () => {
    assert.equal(pagePastEnd({ page: 99, total: 46, pageSize: 12 }), true);
    assert.equal(pagePastEnd({ page: 5, total: 48, pageSize: 12 }), true);
    assert.equal(pagePastEnd({ page: 4, total: 46, pageSize: 12 }), false);
    assert.equal(pagePastEnd({ page: 2, total: 0, pageSize: 12 }), true);
  });

  it("is never true for the first page or without a usable count", () => {
    assert.equal(pagePastEnd({ page: 1, total: 0, pageSize: 12 }), false);
    assert.equal(pagePastEnd({ page: 9, pageSize: 12 }), false);
    assert.equal(pagePastEnd({ page: 9, total: null, pageSize: 12 }), false);
    assert.equal(pagePastEnd({ page: 9, total: 46 }), false);
    assert.equal(pagePastEnd({ page: 9, total: 46, pageSize: 0 }), false);
    assert.equal(pagePastEnd({ page: 9, total: Number.NaN, pageSize: 12 }), false);
  });
});

describe("resultCountLabel", () => {
  it("names what the number counts", () => {
    assert.equal(resultCountLabel(53), "53 results");
    assert.equal(resultCountLabel(1), "1 result");
    assert.equal(resultCountLabel(0), "0 results");
    assert.equal(resultCountLabel(120000), "1,20,000 results");
  });
});
