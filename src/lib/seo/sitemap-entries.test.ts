import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SITEMAP_LIMIT_PER_TYPE,
  STATIC_PUBLIC_ROUTES,
  journalEntries,
  openingEntries,
  organisationEntries,
  personEntries,
  projectEntries,
  staticEntries,
  uniqueEntries,
} from "@/lib/seo/sitemap-entries";

const ORIGIN = "https://identiti.example";
const DEMO = "a0000000-0000-4000-8000-000000000001";
const LIVE = "3f2b8c1e-7d4a-4f6b-9a1c-2e5d8f0b7c3a";
const LIVE_2 = "9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f";

const urls = (entries: { url: string }[]) => entries.map((entry) => entry.url);

describe("staticEntries", () => {
  it("lists every public directory on the origin", () => {
    const entries = staticEntries(ORIGIN);
    assert.equal(entries.length, STATIC_PUBLIC_ROUTES.length);
    assert.ok(urls(entries).includes(`${ORIGIN}/`));
    assert.ok(urls(entries).includes(`${ORIGIN}/professionals`));
    assert.ok(!urls(entries).some((url) => /\/(admin|settings|messages|search|feed)/.test(url)));
  });
  it("leaves out a skipped route, such as /jobs while it forwards to /careers", () => {
    const entries = staticEntries(ORIGIN, ["/jobs"]);
    assert.equal(entries.length, STATIC_PUBLIC_ROUTES.length - 1);
    assert.ok(!urls(entries).includes(`${ORIGIN}/jobs`));
    assert.ok(urls(entries).includes(`${ORIGIN}/careers`));
  });
});

describe("personEntries", () => {
  it("routes people to their canonical page and skips demo people", () => {
    const entries = personEntries(ORIGIN, [
      { id: LIVE, handle: "asha", occupation_mode: "white_collar", updated_at: "2026-11-01T10:00:00Z" },
      { id: LIVE_2, handle: "ravi", occupation_mode: "blue_collar", updated_at: null },
      { id: DEMO, handle: "demo-person", occupation_mode: "white_collar" },
    ]);
    assert.deepEqual(urls(entries), [`${ORIGIN}/professionals/asha`, `${ORIGIN}/gig-workers/ravi`]);
    assert.ok(entries[0].lastModified instanceof Date);
    assert.equal(entries[1].lastModified, undefined);
  });
  it("tolerates an errored query (null rows)", () => {
    assert.deepEqual(personEntries(ORIGIN, null), []);
  });
});

describe("organisationEntries", () => {
  it("uses the brand route for the passport kind", () => {
    const entries = organisationEntries(ORIGIN, [
      { id: LIVE, slug: "acme-build", organisation_type: "general_contractor", passport_kind: "service_brand" },
      { id: LIVE_2, slug: "tilecraft", organisation_type: "manufacturer", passport_kind: null },
      { id: "5a6b7c8d-1e2f-4a3b-8c4d-5e6f7a8b9c0d", slug: "studio", organisation_type: "other", passport_kind: "other" },
      { id: DEMO, slug: "demo-co", organisation_type: "developer", passport_kind: "service_brand" },
    ]);
    assert.deepEqual(urls(entries), [
      `${ORIGIN}/service-brands/acme-build`,
      `${ORIGIN}/product-brands/tilecraft`,
      `${ORIGIN}/companies/studio`,
    ]);
  });
});

describe("projectEntries", () => {
  it("lists verified, non-demo projects only", () => {
    const entries = projectEntries(ORIGIN, [
      { id: LIVE, slug: "tower-a", verified: true },
      { id: LIVE_2, slug: "unverified", verified: false },
      { id: DEMO, slug: "demo-project", verified: true },
    ]);
    assert.deepEqual(urls(entries), [`${ORIGIN}/projects/tower-a`]);
  });
});

describe("journalEntries", () => {
  it("lists published public journals and never unlisted, private, draft or restricted ones", () => {
    const base = { status: "published", visibility: "public", moderation_status: "clean" };
    const entries = journalEntries(ORIGIN, [
      { id: LIVE, slug: "metro-depot", ...base },
      { id: LIVE_2, slug: "unlisted", ...base, visibility: "unlisted" },
      { id: "1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e", slug: "private", ...base, visibility: "private" },
      { id: "2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f", slug: "draft", ...base, status: "draft" },
      { id: "3d4e5f6a-7b8c-4d9e-8f1a-2b3c4d5e6f7a", slug: "restricted", ...base, moderation_status: "restricted" },
      { id: DEMO, slug: "demo-journal", ...base },
    ]);
    assert.deepEqual(urls(entries), [`${ORIGIN}/journals/metro-depot`]);
  });
});

describe("openingEntries", () => {
  it("lists open, non-demo jobs and gigs on their canonical routes", () => {
    const rows = [
      { id: LIVE, closed_at: null, created_at: "2026-11-20T00:00:00Z" },
      { id: LIVE_2, closed_at: "2026-11-25T00:00:00Z" },
      { id: DEMO, closed_at: null },
    ];
    assert.deepEqual(urls(openingEntries(ORIGIN, "job", rows)), [`${ORIGIN}/jobs/${LIVE}`]);
    assert.deepEqual(urls(openingEntries(ORIGIN, "gig", rows)), [`${ORIGIN}/gigs/${LIVE}`]);
  });
});

describe("caps and de-duplication", () => {
  it("caps each record type", () => {
    const rows = Array.from({ length: SITEMAP_LIMIT_PER_TYPE + 25 }, (_, index) => ({
      id: `3f2b8c1e-7d4a-4f6b-9a1c-${String(index).padStart(12, "1")}`,
      closed_at: null,
    }));
    assert.equal(openingEntries(ORIGIN, "job", rows).length, SITEMAP_LIMIT_PER_TYPE);
  });
  it("drops repeated URLs", () => {
    const entries = uniqueEntries([{ url: `${ORIGIN}/a` }, { url: `${ORIGIN}/b` }, { url: `${ORIGIN}/a` }]);
    assert.deepEqual(urls(entries), [`${ORIGIN}/a`, `${ORIGIN}/b`]);
  });
});
