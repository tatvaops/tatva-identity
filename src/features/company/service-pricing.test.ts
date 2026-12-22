import assert from "node:assert/strict";
import { test } from "node:test";
import { servicePricingLabel } from "./service-pricing";

test("a bare billing token is spelled out", () => {
  assert.equal(servicePricingLabel("project"), "Priced per project");
  assert.equal(servicePricingLabel(" Project "), "Priced per project");
  assert.equal(servicePricingLabel("per_shift"), "Priced per shift");
  assert.equal(servicePricingLabel("hourly"), "Priced per hour");
  assert.equal(servicePricingLabel("per sqft"), "Priced per sq ft");
  assert.equal(servicePricingLabel("annual"), "Annual contract");
  assert.equal(servicePricingLabel("retainer"), "Retainer");
  assert.equal(servicePricingLabel("fixed_price"), "Fixed price");
});

test("longer text is kept as typed, with a capital", () => {
  assert.equal(servicePricingLabel("quoted after a site visit"), "Quoted after a site visit");
  assert.equal(servicePricingLabel("Rate card on request"), "Rate card on request");
});

test("a label is not relabelled", () => {
  assert.equal(servicePricingLabel(servicePricingLabel("project")), "Priced per project");
  assert.equal(servicePricingLabel(servicePricingLabel("annual")), "Annual contract");
});

test("empty and seed filler values give no line", () => {
  assert.equal(servicePricingLabel(null), null);
  assert.equal(servicePricingLabel("  "), null);
  assert.equal(servicePricingLabel("Quoted per project (demonstration)"), null);
  assert.equal(servicePricingLabel("fictional offering"), null);
});
