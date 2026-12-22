import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { stripBadgeExtension } from "@/lib/embed/badge-key";
import { badgePath } from "@/lib/embed/snippets";

describe("stripBadgeExtension", () => {
  it("removes one trailing .svg and nothing else", () => {
    assert.equal(stripBadgeExtension("asha-rao.svg"), "asha-rao");
    assert.equal(stripBadgeExtension("asha-rao.SVG"), "asha-rao");
    assert.equal(stripBadgeExtension("asha-rao"), "asha-rao");
    assert.equal(stripBadgeExtension("asha.rao"), "asha.rao");
    // A handle that itself ends in .svg is linked as <handle>.svg.svg by the snippets.
    assert.equal(stripBadgeExtension("studio.svg.svg"), "studio.svg");
    assert.equal(stripBadgeExtension(".svg"), ".svg");
  });
});

describe("badge paths and the session proxy", () => {
  // Read as text: importing src/proxy.ts would pull in the session client.
  const source = readFileSync(new URL("../../proxy.ts", import.meta.url), "utf8");
  const literal = /matcher:\s*\[\s*("(?:[^"\\]|\\.)*")/.exec(source);
  assert.ok(literal, "proxy matcher found");
  const matcher = new RegExp(`^${JSON.parse(literal[1]) as string}$`);

  it("the proxy does not run for the badge URLs the snippets produce", () => {
    assert.equal(matcher.test("/feed"), true, "sanity: ordinary pages are matched");
    for (const path of [
      badgePath({ kind: "person", handle: "asha-rao", name: "Asha Rao" }),
      badgePath({ kind: "company", slug: "acme-interiors", name: "Acme" }, { theme: "dark", size: "sm" }),
    ]) {
      const pathname = path.split("?")[0];
      assert.equal(matcher.test(pathname), false, pathname);
    }
  });

  it("skips the other cookie-free public surfaces and keeps ordinary pages", () => {
    for (const pathname of [
      "/embed/person/asha-rao",
      "/embed/company/acme-interiors",
      "/badge/person/asha-rao",
      "/feeds/jobs.xml",
      "/feeds/jobs.json",
      "/feeds/indeed.xml",
      "/poster/job/7d3c",
      "/poster/person/asha-rao",
      "/professionals/asha-rao/opengraph-image",
      "/companies/acme/twitter-image",
    ]) {
      assert.equal(matcher.test(pathname), false, pathname);
    }
    for (const pathname of ["/feed", "/feed/saved", "/verify", "/verify/asha-rao", "/hire/plumber/pune", "/embedded-stories", "/posters"]) {
      assert.equal(matcher.test(pathname), true, pathname);
    }
  });
});
