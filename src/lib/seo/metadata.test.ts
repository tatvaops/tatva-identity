import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Metadata } from "next";
import type { PublicProfile } from "@/lib/types/identity";
import { journalMetadata, openingMetadata, organisationMetadata, personMetadata, productMetadata, projectMetadata } from "@/lib/seo/metadata";

const DEMO = "a0000000-0000-4000-8000-000000000001";
const LIVE = "3f2b8c1e-7d4a-4f6b-9a1c-2e5d8f0b7c3a";

function canonical(meta: Metadata) {
  const value = meta.alternates?.canonical;
  return typeof value === "string" ? new URL(value).pathname : null;
}

function noindexed(meta: Metadata) {
  return typeof meta.robots === "object" && meta.robots !== null && meta.robots.index === false;
}

const profile = {
  id: LIVE,
  handle: "ravi",
  fullName: "Ravi K",
  headline: null,
  about: "Private about",
  avatarPath: null,
  occupationMode: "blue_collar",
  city: "Pune",
  aboutVisibleTo: "connections",
  locationVisibleTo: "public",
  availabilityVisibleTo: "public",
  preferredWorkLocations: [],
  preferredRoles: [],
  preferredCities: [],
} as unknown as PublicProfile;

describe("personMetadata", () => {
  it("uses the canonical person route and never an audience-limited about", () => {
    const meta = personMetadata(profile);
    assert.equal(canonical(meta), "/gig-workers/ravi");
    assert.notEqual(meta.description, "Private about");
    assert.equal(noindexed(meta), false);
  });
  it("uses a public about when there is no headline", () => {
    assert.equal(personMetadata({ ...profile, aboutVisibleTo: "public" }).description, "Private about");
  });
  it("prefers the headline and routes office roles to /professionals", () => {
    const meta = personMetadata({ ...profile, headline: "Site engineer", occupationMode: "white_collar" });
    assert.equal(meta.description, "Site engineer");
    assert.equal(canonical(meta), "/professionals/ravi");
  });
  it("noindexes demo people", () => {
    assert.equal(noindexed(personMetadata({ ...profile, id: DEMO })), true);
  });
});

describe("organisationMetadata", () => {
  const org = {
    id: LIVE,
    slug: "acme",
    name: "Acme",
    tagline: null,
    about: "About Acme",
    passportKind: "product_brand" as const,
    logoPath: null,
    coverPath: null,
  };
  it("points to the brand route for the passport kind", () => {
    assert.equal(canonical(organisationMetadata(org)), "/product-brands/acme");
    assert.equal(canonical(organisationMetadata({ ...org, passportKind: "other" })), "/companies/acme");
  });
  it("noindexes demo organisations", () => {
    assert.equal(noindexed(organisationMetadata({ ...org, id: DEMO })), true);
  });
  it("builds product pages under their brand", () => {
    const meta = productMetadata(org, { id: LIVE, slug: "tile x", name: "Tile X", description: null, photo_url: null });
    assert.equal(canonical(meta), "/product-brands/acme/products/tile%20x");
    assert.equal(noindexed(productMetadata({ ...org, id: DEMO }, { id: LIVE, slug: "t", name: "T", description: null, photo_url: null })), true);
  });
});

describe("projectMetadata", () => {
  it("indexes live projects and noindexes demo ones", () => {
    const project = { id: LIVE, slug: "tower-a", name: "Tower A", summary: "Summary", coverImageUrl: null };
    assert.equal(canonical(projectMetadata(project)), "/projects/tower-a");
    assert.equal(noindexed(projectMetadata(project)), false);
    assert.equal(noindexed(projectMetadata({ ...project, id: DEMO })), true);
  });
});

describe("journalMetadata", () => {
  const journal = {
    id: LIVE,
    slug: "metro-depot",
    title: "Metro depot",
    description: "Owner description",
    coverMedia: null,
    status: "published",
    visibility: "public",
    moderationStatus: "clean",
  };
  it("indexes only published public journals and uses the owner's description", () => {
    const meta = journalMetadata(journal);
    assert.equal(canonical(meta), "/journals/metro-depot");
    assert.equal(meta.description, "Owner description");
    assert.equal(noindexed(meta), false);
  });
  it("noindexes unlisted, private, unpublished, restricted and demo journals", () => {
    for (const change of [
      { visibility: "unlisted" },
      { visibility: "private" },
      { status: "draft" },
      { moderationStatus: "restricted" },
      { id: DEMO },
    ]) {
      assert.equal(noindexed(journalMetadata({ ...journal, ...change })), true, JSON.stringify(change));
    }
  });
});

describe("openingMetadata", () => {
  it("indexes open jobs and gigs, noindexes closed and demo ones", () => {
    const job = { id: LIVE, title: "Engineer", description: null, closedAt: null };
    assert.equal(canonical(openingMetadata("job", job)), `/jobs/${LIVE}`);
    assert.equal(canonical(openingMetadata("gig", job)), `/gigs/${LIVE}`);
    assert.equal(noindexed(openingMetadata("job", job)), false);
    assert.equal(noindexed(openingMetadata("job", { ...job, closedAt: "2026-11-01T00:00:00Z" })), true);
    assert.equal(noindexed(openingMetadata("gig", { ...job, id: DEMO })), true);
  });
});
