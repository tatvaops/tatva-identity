import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import nextConfig from "../../../next.config";
import { isPrivatePath, robotsDisallowRules } from "@/lib/seo/private-paths";

const PRIVATE = [
  "/admin",
  "/admin/people/1",
  "/api/search/discover",
  "/auth/sign-in",
  "/auth/callback",
  "/messages",
  "/notifications",
  "/settings",
  "/saved",
  "/insights",
  "/applications",
  "/onboarding",
  "/passport",
  "/passport/documents",
  "/graph",
  "/network",
  "/connections",
  "/followers",
  "/profile",
  "/feed",
  "/search",
  "/forum/new/product/a1",
  "/companies/new",
  "/journals/new",
  "/projects/new",
  "/companies/acme/edit",
  "/jobs/j1/edit",
  "/gigs/g1/edit",
  "/jobs/j1/applications",
  "/gigs/g1/applications",
  "/jobs/create",
  "/gigs/create",
  "/jobs/alerts",
  "/join",
  "/join/Ab3_x-9QrT2mZk7LwP0vYc1NdE5fGh8J",
  "/confirm/Zq8_k-3TrW5mYb7NcP1vXd2LfG6hJ9sA",
  "/offline",
];

const PUBLIC = [
  "/",
  "/professionals",
  "/professionals/asha",
  "/gig-workers/ravi",
  "/service-brands/acme",
  "/product-brands/acme",
  "/product-brands/acme/products/tile-x",
  "/companies",
  "/companies/acme",
  "/companies/newco",
  "/journals",
  "/journals/tower",
  "/journals/new-tower",
  "/projects",
  "/projects/newark-mall",
  "/jobs",
  "/jobs/j1",
  "/jobs/editor-role",
  "/gigs/g1",
  "/careers",
  "/careers/j1",
  "/passport/asha",
  "/org/acme/passport",
  "/forums",
  "/services",
  "/skills",
  "/settingsx",
  "/joinery",
  "/confirmations",
  "/offlineness",
];

/** Google's robots.txt matching: "*" is any run of characters, a trailing "$" anchors the end. */
function robotsMatches(rule: string, url: string) {
  const anchored = rule.endsWith("$");
  const body = (anchored ? rule.slice(0, -1) : rule)
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`).test(url);
}

function robotsBlocks(url: string) {
  return robotsDisallowRules().some((rule) => robotsMatches(rule, url));
}

async function noindexMatchers() {
  assert.ok(nextConfig.headers);
  const rules = await nextConfig.headers();
  const noindex = rules.filter((rule) => rule.headers.some((h) => h.key === "X-Robots-Tag" && h.value === "noindex, nofollow"));
  assert.ok(noindex.length > 0);
  return noindex.map((rule) => getPathMatch(rule.source, { strict: true, removeUnnamedParams: true }));
}

describe("isPrivatePath", () => {
  it("marks workspace, account and form pages private", () => {
    for (const path of PRIVATE) assert.equal(isPrivatePath(path), true, path);
  });
  it("keeps public directories and detail pages public", () => {
    for (const path of PUBLIC) assert.equal(isPrivatePath(path), false, path);
  });
});

describe("robots.txt rules", () => {
  it("block every private path, with and without a query string", () => {
    for (const path of PRIVATE) {
      assert.equal(robotsBlocks(path), true, path);
      assert.equal(robotsBlocks(`${path}?tab=1`), true, `${path}?tab=1`);
    }
  });
  it("leave public pages crawlable", () => {
    for (const path of PUBLIC) {
      assert.equal(robotsBlocks(path), false, path);
      assert.equal(robotsBlocks(`${path}?page=2`), false, `${path}?page=2`);
    }
  });
});

describe("X-Robots-Tag header sources in next.config.ts", () => {
  it("match exactly the private paths", async () => {
    const matchers = await noindexMatchers();
    for (const path of [...PRIVATE, ...PUBLIC]) {
      const matched = matchers.some((match) => match(path) !== false);
      assert.equal(matched, isPrivatePath(path), path);
    }
  });
  it("keep the security headers on every path", async () => {
    assert.ok(nextConfig.headers);
    const rules = await nextConfig.headers();
    const all = rules.find((rule) => rule.source === "/:path*");
    assert.ok(all);
    for (const key of ["Content-Security-Policy", "X-Frame-Options", "Strict-Transport-Security", "X-Content-Type-Options"]) {
      assert.ok(all.headers.some((h) => h.key === key), key);
    }
  });
});
