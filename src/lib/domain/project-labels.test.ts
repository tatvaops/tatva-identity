import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isMonetaryValueLabel, projectValueStatLabel } from "./project-labels";

describe("project value stat label", () => {
  it("treats rupee amounts as monetary", () => {
    for (const value of ["₹42L", "₹ 42 L", "₹1.1Cr interiors", "Rs 3,00,000", "Rs. 45 lakh", "Rs 42 L", "INR 5 lakh", "inr 12,50,000", "2 crore fit-out", "85 lakhs", "85 lakh+", "1.1 Cr", "Rupees 4 crore", "5 lakh loan-funded", "₹2 lakh per sq ft"]) {
      assert.equal(isMonetaryValueLabel(value), true, value);
      assert.equal(projectValueStatLabel(value), "Project value", value);
    }
  });

  it("treats amounts in other currencies as monetary", () => {
    for (const value of ["$2M", "USD 1.2 million", "US$ 3m", "US$3m", "€400k", "AED 3 million", "aed 250,000"]) {
      assert.equal(isMonetaryValueLabel(value), true, value);
    }
  });

  it("treats scope text as not monetary", () => {
    for (const value of ["Line commissioning", "13 months", "Civil works", "4 floors", "12 lines commissioned", "3 cranes", "Interiors and MEP", "Doors 12 nos", "2,400 sq ft", "Used 2 cranes", "Stairs 3 flights"]) {
      assert.equal(isMonetaryValueLabel(value), false, value);
      assert.equal(projectValueStatLabel(value), "Scope", value);
    }
  });

  it("does not read sizes, volumes and block names as money", () => {
    for (const value of ["2 lakh sq ft", "1.2 lakh sqft built-up", "4 Lakh+ sq.ft.", "3 lakhs sft", "1 crore litres", "2 lakh L", "5 lakh units", "1 crore bricks", "20 L tank", "5,000 L/day STP", "3 L-shaped kitchens", "G+4 L block", "42 L"]) {
      assert.equal(isMonetaryValueLabel(value), false, value);
      assert.equal(projectValueStatLabel(value), "Scope", value);
    }
  });

  it("needs a number next to the currency mark", () => {
    for (const value of ["₹ on request", "₹", "Rs. on request", "USD pricing on request", "Paid in $"]) {
      assert.equal(isMonetaryValueLabel(value), false, value);
    }
  });

  it("leaves a bare number as scope", () => {
    assert.equal(projectValueStatLabel("45,00,000"), "Scope");
  });

  it("handles empty input", () => {
    assert.equal(isMonetaryValueLabel(null), false);
    assert.equal(isMonetaryValueLabel(undefined), false);
    assert.equal(isMonetaryValueLabel("   "), false);
    assert.equal(projectValueStatLabel(null), "Scope");
  });
});
