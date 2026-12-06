import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { requiresSignIn, skipsOnboardingGate } from "@/lib/auth/route-gate";

describe("requiresSignIn", () => {
  it("protects the signed-in workspace", () => {
    for (const path of [
      "/admin",
      "/admin/people/123",
      "/messages",
      "/notifications",
      "/settings",
      "/saved",
      "/applications",
      "/network",
      "/connections",
      "/followers",
      "/passport",
      "/passport/",
      "/passport/documents",
      "/jobs/create",
      "/gigs/create",
      "/companies/new",
      "/journals/new",
      "/forum/new/service_brand/abc",
      "/jobs/0d5c/edit",
      "/jobs/0d5c/applications",
      "/gigs/0d5c/applications",
      "/companies/acme/edit",
    ]) {
      assert.equal(requiresSignIn(path), true, path);
    }
  });

  it("keeps public pages public, including slugs that start like a protected word", () => {
    for (const path of [
      "/",
      "/companies/newbuild-interiors",
      "/companies/acme",
      "/companies/acme/followers",
      "/passport/ananya",
      "/professionals/applications",
      "/jobs",
      "/jobs/0d5c",
      "/careers/0d5c",
      "/journals",
      "/journals/newtown-villa",
      "/search",
      "/forum/go/service_brand/abc",
      "/messages-help",
    ]) {
      assert.equal(requiresSignIn(path), false, path);
    }
  });
});

describe("skipsOnboardingGate", () => {
  it("lets onboarding, auth and API routes through", () => {
    assert.equal(skipsOnboardingGate("/onboarding"), true);
    assert.equal(skipsOnboardingGate("/api/search/discover"), true);
    assert.equal(skipsOnboardingGate("/auth/callback"), true);
    assert.equal(skipsOnboardingGate("/feed"), false);
    assert.equal(skipsOnboardingGate("/onboardingx"), false);
  });
});
