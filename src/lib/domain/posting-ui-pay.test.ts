import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildPayLabel, formatInrCompact, formatInrFull, groupIndian, parseInrAmount } from "@/lib/domain/posting-ui-pay";

describe("posting pay helper", () => {
  it("reads plain, grouped and Indian-unit amounts", () => {
    assert.equal(parseInrAmount("45000"), 45000);
    assert.equal(parseInrAmount("45,000"), 45000);
    assert.equal(parseInrAmount("₹ 900"), 900);
    assert.equal(parseInrAmount("Rs. 1200"), 1200);
    assert.equal(parseInrAmount("45k"), 45000);
    assert.equal(parseInrAmount("4.5L"), 450000);
    assert.equal(parseInrAmount("4.5 lakh"), 450000);
    assert.equal(parseInrAmount("12 lacs"), 1200000);
    assert.equal(parseInrAmount("1.2cr"), 12000000);
    assert.equal(parseInrAmount("2 crore"), 20000000);
  });

  it("rejects text that is not an amount", () => {
    assert.equal(parseInrAmount(""), null);
    assert.equal(parseInrAmount("negotiable"), null);
    assert.equal(parseInrAmount("0"), null);
    assert.equal(parseInrAmount("4.5 million"), null);
    assert.equal(parseInrAmount("-500"), null);
  });

  it("groups digits the Indian way", () => {
    assert.equal(groupIndian(999), "999");
    assert.equal(groupIndian(45000), "45,000");
    assert.equal(groupIndian(450000), "4,50,000");
    assert.equal(groupIndian(12345678), "1,23,45,678");
    assert.equal(formatInrFull(450000), "₹4,50,000");
  });

  it("formats compact amounts with lakh and crore", () => {
    assert.equal(formatInrCompact(900), "₹900");
    assert.equal(formatInrCompact(45000), "₹45,000");
    assert.equal(formatInrCompact(450000), "₹4.5 L");
    assert.equal(formatInrCompact(600000), "₹6 L");
    assert.equal(formatInrCompact(12000000), "₹1.2 Cr");
  });

  it("builds ranges that share a unit", () => {
    assert.equal(buildPayLabel({ min: 450000, max: 600000, period: "year" }), "₹4.5–6 L per year");
    assert.equal(buildPayLabel({ min: 25000, max: 30000, period: "month" }), "₹25,000–30,000 per month");
    assert.equal(buildPayLabel({ min: 800000, max: 12000000, period: "year" }), "₹8 L–₹1.2 Cr per year");
  });

  it("handles single values, reversed and equal ranges", () => {
    assert.equal(buildPayLabel({ min: 900, max: null, period: "day" }), "₹900 per day");
    assert.equal(buildPayLabel({ min: null, max: 1200, period: "shift" }), "Up to ₹1,200 per shift");
    assert.equal(buildPayLabel({ min: 1000, max: 800, period: "day" }), "₹800–1,000 per day");
    assert.equal(buildPayLabel({ min: 900, max: 900, period: "day" }), "₹900 per day");
    assert.equal(buildPayLabel({ min: 50000, max: null, period: "project" }), "₹50,000 for the project");
    assert.equal(buildPayLabel({ min: null, max: null, period: "year" }), "");
  });

  it("never rounds an amount or shows the wrong unit", () => {
    assert.equal(buildPayLabel({ min: 9999999, max: null, period: "year" }), "₹99,99,999 per year");
    assert.equal(buildPayLabel({ min: 100400, max: 100450, period: "year" }), "₹1,00,400–1,00,450 per year");
    assert.equal(formatInrCompact(105600), "₹1,05,600");
    assert.equal(formatInrCompact(105000), "₹1.05 L");
    assert.equal(formatInrCompact(10000000), "₹1 Cr");
    assert.equal(formatInrCompact(12345678), "₹1,23,45,678");
    assert.equal(buildPayLabel({ min: 105600, max: 200000, period: "year" }), "₹1,05,600–₹2 L per year");
  });

  it("keeps labels inside the 80 character server limit", () => {
    const label = buildPayLabel({ min: 99999999999, max: 999999999999, period: "project" });
    assert.ok(label.length <= 80, label);
  });
});
