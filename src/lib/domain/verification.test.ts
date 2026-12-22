import { test } from "node:test";
import assert from "node:assert/strict";
import { flagsFromProfile } from "./verification";
import type { PublicProfile } from "@/lib/types/identity";

function profile(overrides: Partial<PublicProfile>): PublicProfile {
  return { identityVerified: false, employmentVerified: false, tradeVerified: false, ...overrides } as PublicProfile;
}

test("employment chip: a completed check never credits an organisation", () => {
  const flag = flagsFromProfile(profile({ employmentVerified: true })).find((item) => item.kind === "employment");
  assert.ok(flag);
  assert.equal(flag.state, "verified");
  // profiles.employment_verified is an operator-set check and names no organisation.
  assert.equal(
    flag.explanation,
    "An employment check is complete for this profile. It does not name an organisation. Payroll stays private.",
  );
  assert.doesNotMatch(flag.explanation, /verified by the organisation/i);
  assert.notEqual(flag.verifiedBy, "Organisation");
  assert.equal(flag.verifiedBy, "Tatva IDENTITI");
});

test("employment chip: without a check it says no organisation has confirmed employment", () => {
  const flag = flagsFromProfile(profile({})).find((item) => item.kind === "employment");
  assert.ok(flag);
  assert.equal(flag.state, "not_submitted");
  assert.equal(flag.verifiedBy, undefined);
});
