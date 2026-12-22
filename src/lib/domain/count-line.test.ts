import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatCount, formatCountLine, pluralNoun } from "@/lib/domain/count-line";

describe("formatCountLine", () => {
  it("prints a count with the right noun form", () => {
    assert.equal(formatCountLine(128, "live passport"), "128 live passports");
    assert.equal(formatCountLine(1, "live passport"), "1 live passport");
    assert.equal(formatCountLine(2, "company"), "2 companies");
    assert.equal(formatCountLine(1, "companies"), "1 company");
    assert.equal(formatCountLine(3, "jobs"), "3 jobs");
    assert.equal(formatCountLine(1, "jobs"), "1 job");
  });

  it("groups digits the Indian way", () => {
    assert.equal(formatCountLine(123456, "worker"), "1,23,456 workers");
    assert.equal(formatCount(1000), "1,000");
    assert.equal(formatCount(12.9), "12");
  });

  it("says nothing for unknown, invalid or zero counts", () => {
    assert.equal(formatCountLine(null, "job"), null);
    assert.equal(formatCountLine(undefined, "job"), null);
    assert.equal(formatCountLine(Number.NaN, "job"), null);
    assert.equal(formatCountLine(Number.POSITIVE_INFINITY, "job"), null);
    assert.equal(formatCountLine(0, "job"), null);
    assert.equal(formatCountLine(-4, "job"), null);
    assert.equal(formatCountLine(0.4, "job"), null);
  });

  it("says nothing below the caller's threshold", () => {
    assert.equal(formatCountLine(24, "live passport", { min: 25 }), null);
    assert.equal(formatCountLine(25, "live passport", { min: 25 }), "25 live passports");
    // A threshold below 1 still never prints zero.
    assert.equal(formatCountLine(0, "job", { min: 0 }), null);
  });

  it("uses explicit forms for irregular nouns and drops an empty noun", () => {
    const people = { one: "person", other: "people" };
    assert.equal(formatCountLine(1, people), "1 person");
    assert.equal(formatCountLine(40, people), "40 people");
    assert.equal(formatCountLine(4, "  "), null);
  });
});

describe("pluralNoun", () => {
  it("inflects regular English nouns either way", () => {
    assert.equal(pluralNoun(2, "gig"), "gigs");
    assert.equal(pluralNoun(2, "site journal"), "site journals");
    assert.equal(pluralNoun(2, "business"), "businesses");
    assert.equal(pluralNoun(1, "businesses"), "business");
    assert.equal(pluralNoun(2, "status"), "statuses");
    assert.equal(pluralNoun(2, "day"), "days");
    assert.equal(pluralNoun(2, "box"), "boxes");
    assert.equal(pluralNoun(1, "boxes"), "box");
    assert.equal(pluralNoun(0, "post"), "posts");
  });
});
