import assert from "node:assert/strict";
import { test } from "node:test";
import { brandResultSummary, directoryFacts, verificationLabel } from "./brand-directory";
import { SAMPLE_NETWORK_LEAD } from "./directory-shared";

const DEMO_ID = "a0000000-0000-4000-8000-000000000001";
const LIVE_ID = "3f2c1d9e-7a4b-4c1d-9e2f-5b6a7c8d9e0f";
const PLURAL = ["service brand", "service brands"] as const;

test("a demonstration brand shows no completed check", () => {
  assert.equal(verificationLabel({ id: DEMO_ID, gstVerified: true, kycVerified: true }), null);
  assert.equal(verificationLabel({ id: LIVE_ID, gstVerified: true, kycVerified: true }), "GST + KYC");
  assert.equal(verificationLabel({ id: LIVE_ID, gstVerified: true, kycVerified: false }), "GST verified");
  assert.equal(verificationLabel({ id: LIVE_ID, gstVerified: false, kycVerified: true }), "KYC verified");
  assert.equal(verificationLabel({ id: LIVE_ID, gstVerified: false, kycVerified: false }), null);
});

const SAMPLE_ID = "b2100000-0000-4000-8000-000000000007";
const LIVE_ID_2 = "8d6e1f2a-3b4c-4d5e-8f6a-7b8c9d0e1f2a";

test("the masthead counts live brands only, and never a demonstration brand as checked", () => {
  const demo = { id: DEMO_ID, city: "Pune", gstVerified: true, kycVerified: true };
  const sample = { id: SAMPLE_ID, city: "Delhi", gstVerified: true, kycVerified: true };
  const live = { id: LIVE_ID, city: "Mumbai", gstVerified: true, kycVerified: false };
  const live2 = { id: LIVE_ID_2, city: "Pune", gstVerified: false, kycVerified: false };
  assert.equal(directoryFacts([demo, sample], PLURAL), SAMPLE_NETWORK_LEAD, "demonstration brands only: no number");
  assert.equal(directoryFacts([demo, sample, live], PLURAL), "1 service brand, with a completed GST or KYC check.");
  assert.equal(
    directoryFacts([demo, live, sample, live2], PLURAL),
    "2 service brands across 2 cities, 1 with a completed GST or KYC check.",
  );
  assert.equal(directoryFacts([live2], PLURAL), "1 service brand.");
  assert.equal(directoryFacts([{ ...live2, gstVerified: true }, live], PLURAL), "2 service brands across 2 cities, all with a completed GST or KYC check.");
  assert.equal(directoryFacts([], PLURAL), null);
});

test("given the grid's count, the masthead also names the Demo brands listed beside the live ones", () => {
  const demo = { id: DEMO_ID, city: "Pune", gstVerified: true, kycVerified: true };
  const sample = { id: SAMPLE_ID, city: "Delhi", gstVerified: true, kycVerified: true };
  const live = { id: LIVE_ID, city: "Mumbai", gstVerified: true, kycVerified: false };
  const live2 = { id: LIVE_ID_2, city: "Pune", gstVerified: false, kycVerified: false };
  assert.equal(
    directoryFacts([demo, sample, live], PLURAL, 6),
    "1 service brand, with a completed GST or KYC check, plus 5 Demo service brands.",
  );
  assert.equal(directoryFacts([live2, demo], PLURAL, 2), "1 service brand, plus 1 Demo service brand.");
  assert.equal(
    directoryFacts([demo, live, sample, live2], PLURAL, 3),
    "2 service brands across 2 cities, 1 with a completed GST or KYC check, plus 1 Demo service brand.",
  );
  // The grid lists only live brands: nothing to add.
  assert.equal(directoryFacts([live2], PLURAL, 1), "1 service brand.");
  // Demonstration brands only: still the sample lead, never a number.
  assert.equal(directoryFacts([demo, sample], PLURAL, 2), SAMPLE_NETWORK_LEAD);
});

test("the result line counts what the grid lists and says when only sample listings match", () => {
  const base = { plural: PLURAL, boardListed: 6 };
  assert.equal(brandResultSummary({ ...base, listed: 6, samples: 30, hasFilters: false }), "Showing 6 service brands");
  assert.equal(brandResultSummary({ ...base, listed: 2, samples: 4, hasFilters: true }), "Showing 2 of 6 service brands");
  assert.equal(brandResultSummary({ ...base, listed: 6, samples: 0, hasFilters: true }), "Showing 6 service brands");
  assert.equal(brandResultSummary({ ...base, listed: 0, samples: 3, hasFilters: true }), "Only sample listings match");
  assert.equal(brandResultSummary({ ...base, listed: 0, samples: 0, hasFilters: true }), "No service brands match");
  assert.equal(brandResultSummary({ ...base, listed: 0, samples: 30, hasFilters: false }), null, "the open fold speaks for itself");
  assert.equal(brandResultSummary({ ...base, boardListed: 1, listed: 1, samples: 0, hasFilters: false }), "Showing 1 service brand");
});
