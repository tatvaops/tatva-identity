import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nextFromRequest, safeNextPath } from "@/lib/auth/next-path";

describe("post-auth redirects", () => {
  it("allows in-app paths and keeps their query", () => {
    assert.equal(safeNextPath("/passport"), "/passport");
    assert.equal(safeNextPath("/jobs/create"), "/jobs/create");
    assert.equal(safeNextPath("/messages?c=11111111-1111-4111-8111-111111111111"), "/messages?c=11111111-1111-4111-8111-111111111111");
    assert.equal(safeNextPath("/jobs?q=site%20engineer&page=2"), "/jobs?q=site%20engineer&page=2");
  });

  it("rejects open redirects", () => {
    for (const value of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "/%5Cevil.example",
      "/%5cevil.example",
      "/.//evil.example",
      "/././/evil.example",
      "/a/..//evil.example",
      "/%2F%2Fevil.example",
      "/onboarding?next=https://evil.example",
      "/\tevil",
      "/%00",
      "javascript:alert(1)",
      "evil.example",
      "",
      null,
      undefined,
    ]) {
      assert.equal(safeNextPath(value), "/feed", String(value));
    }
  });

  it("falls back when the parameter is repeated, which arrives as an array", () => {
    assert.equal(safeNextPath(["/passport", "/jobs"]), "/feed");
    assert.equal(safeNextPath(["/passport"]), "/feed");
    assert.equal(safeNextPath([]), "/feed");
  });

  it("normalises harmless dot segments", () => {
    assert.equal(safeNextPath("/jobs/../passport"), "/passport");
  });

  it("builds next from a request path and query", () => {
    assert.equal(nextFromRequest("/jobs/123/applications", "?status=new"), "/jobs/123/applications?status=new");
    assert.equal(nextFromRequest("/messages", ""), "/messages");
  });
});
