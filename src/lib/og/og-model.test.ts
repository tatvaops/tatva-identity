import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PublicProfile } from "@/lib/types/identity";
import {
  DEMONSTRATION_LABEL,
  genericCard,
  gigCard,
  jobCard,
  journalCard,
  journalIsShareable,
  organisationCard,
  personCard,
  projectCard,
  type OgCard,
  type OgEntityCard,
  type OgJournal,
  type OgOrganisation,
} from "@/lib/og/og-model";

const DEMO = "a0000000-0000-4000-8000-000000000001";
const LIVE = "3f2b8c1e-7d4a-4f6b-9a1c-2e5d8f0b7c3a";

function entity(card: OgCard): OgEntityCard {
  assert.equal(card.kind, "entity");
  return card as OgEntityCard;
}

const profile = {
  id: LIVE,
  handle: "ravi",
  fullName: "Ravi Kumar",
  headline: "Site supervisor, interior fit-outs",
  about: "Private about",
  avatarPath: "avatars/ravi.jpg",
  occupationMode: "white_collar",
  professionalTitle: "supervisor",
  city: "Pune",
  state: "Maharashtra",
  locality: "Baner",
  preferredWorkLocations: [],
  preferredRoles: [],
  preferredCities: [],
  aboutVisibleTo: "public",
  locationVisibleTo: "public",
  availabilityVisibleTo: "public",
  identityVerified: true,
  employmentVerified: false,
  tradeVerified: false,
} as unknown as PublicProfile;

const org: OgOrganisation = {
  id: LIVE,
  slug: "acme-interiors",
  name: "Acme Interiors",
  tagline: "Turnkey office fit-outs",
  type: "general_contractor",
  industry: "Interiors",
  city: "Mumbai",
  state: "Maharashtra",
  logoPath: "logos/acme.png",
  passportKind: "other",
  gstVerified: true,
  kycVerified: false,
};

describe("personCard", () => {
  it("shows the name, headline, place and only the true verification flags", () => {
    const card = entity(personCard(profile));
    assert.equal(card.eyebrow, "Professional");
    assert.equal(card.title, "Ravi Kumar");
    assert.equal(card.subtitle, "Site supervisor, interior fit-outs");
    assert.equal(card.detail, "Pune, Maharashtra");
    assert.deepEqual(card.chips, ["Identity verified"]);
    assert.equal(card.demo, false);
    assert.deepEqual(card.media, { shape: "circle", path: "avatars/ravi.jpg" });
    assert.equal(card.monogram, "RK");
  });

  it("draws no chip for an unverified person", () => {
    const card = entity(personCard({ ...profile, identityVerified: false }));
    assert.deepEqual(card.chips, []);
  });

  it("lists every flag that is true", () => {
    const card = entity(personCard({ ...profile, employmentVerified: true, tradeVerified: true }));
    assert.deepEqual(card.chips, ["Identity verified", "Employment verified", "Trade verified"]);
  });

  it("hides the place when location is not public", () => {
    const card = entity(personCard({ ...profile, locationVisibleTo: "connections" }));
    assert.equal(card.detail, null);
  });

  it("labels gig workers, passports and demonstration records", () => {
    assert.equal(entity(personCard({ ...profile, occupationMode: "blue_collar" })).eyebrow, "Gig worker");
    assert.equal(entity(personCard(profile, "passport")).eyebrow, "Passport");
    assert.equal(entity(personCard({ ...profile, id: DEMO })).demo, true);
  });

  it("falls back to the role label, then nothing, when there is no headline", () => {
    assert.equal(entity(personCard({ ...profile, headline: null })).subtitle, "Supervisor");
    assert.equal(entity(personCard({ ...profile, headline: null, professionalTitle: null })).subtitle, null);
  });

  it("never puts the private about text on the card", () => {
    const card = entity(personCard({ ...profile, headline: null, professionalTitle: null }));
    assert.equal(JSON.stringify(card).includes("Private about"), false);
  });

  it("is the generic card when the record is missing", () => {
    assert.deepEqual(personCard(null), genericCard());
    assert.deepEqual(personCard(undefined), genericCard());
  });

  it("uses the handle when the name cannot be drawn", () => {
    assert.equal(entity(personCard({ ...profile, fullName: "\u0906\u0936\u093e" })).title, "ravi");
  });
});

describe("organisationCard", () => {
  it("shows the organisation with chips for true flags only", () => {
    const card = entity(organisationCard(org));
    assert.equal(card.eyebrow, "Company");
    assert.equal(card.title, "Acme Interiors");
    assert.equal(card.subtitle, "Turnkey office fit-outs");
    assert.equal(card.detail, "Mumbai, Maharashtra");
    assert.deepEqual(card.chips, ["GST verified"]);
    assert.deepEqual(card.media, { shape: "tile", path: "logos/acme.png" });
  });

  it("draws no chip when the flags are absent (columns not granted)", () => {
    const card = entity(organisationCard({ ...org, gstVerified: undefined, kycVerified: null }));
    assert.deepEqual(card.chips, []);
  });

  it("falls back to type and industry, and labels brand kinds and demos", () => {
    assert.equal(entity(organisationCard({ ...org, tagline: null })).subtitle, "General contractor - Interiors");
    assert.equal(entity(organisationCard({ ...org, passportKind: "service_brand" })).eyebrow, "Service brand");
    assert.equal(entity(organisationCard({ ...org, passportKind: "product_brand" })).eyebrow, "Product brand");
    assert.equal(entity(organisationCard({ ...org, id: DEMO })).demo, true);
    assert.deepEqual(organisationCard(null), genericCard());
  });
});

describe("projectCard", () => {
  const project = {
    id: LIVE,
    name: "Skyline Tower Lobby",
    type: "commercial_interior",
    status: "completed" as const,
    city: "Pune",
    locality: "Baner",
    verified: true,
    coverImageUrl: "https://images.unsplash.com/photo-1",
  };

  it("shows the verified chip only for a verified project", () => {
    const card = entity(projectCard(project));
    assert.equal(card.eyebrow, "Project");
    assert.equal(card.subtitle, "Commercial interior - Completed");
    assert.equal(card.detail, "Baner, Pune");
    assert.deepEqual(card.chips, ["Verified project"]);
    assert.equal(card.media.shape, "cover");
    assert.deepEqual(entity(projectCard({ ...project, verified: false })).chips, []);
  });

  it("is generic when missing and labelled when a demonstration", () => {
    assert.deepEqual(projectCard(null), genericCard());
    assert.equal(entity(projectCard({ ...project, id: DEMO })).demo, true);
  });
});

describe("jobCard and gigCard", () => {
  const job = { id: LIVE, title: "Site Engineer", city: "Pune", employmentType: "permanent" as const, closedAt: null };
  const gig = { id: LIVE, title: "Tile fixing, 2 days", siteName: "Baner site", trade: "Tiling", closedAt: null };
  const employer = { id: LIVE, name: "Acme Interiors", logoPath: "logos/acme.png", gstVerified: true, kycVerified: false };

  it("shows the opening, its employer and the employer's true flags", () => {
    const card = entity(jobCard(job, employer));
    assert.equal(card.eyebrow, "Job opening");
    assert.equal(card.title, "Site Engineer");
    assert.equal(card.subtitle, "Acme Interiors");
    assert.equal(card.detail, "Pune - Permanent");
    assert.deepEqual(card.chips, ["GST verified employer"]);
    assert.equal(card.media.path, "logos/acme.png");
    assert.equal(card.monogram, "AI");
  });

  it("takes the employer's initials from its first two words and drops seed filler from the detail", () => {
    const card = entity(gigCard({ ...gig, siteName: "Demonstration site label" }, { ...employer, name: "Coastal Grid Erectors" }));
    assert.equal(card.monogram, "CG");
    assert.equal(card.detail, "Tiling");
    assert.equal(entity(gigCard(gig, employer)).detail, "Baner site - Tiling");
  });

  it("still renders without a readable employer, with no chips", () => {
    const card = entity(jobCard(job, null));
    assert.equal(card.subtitle, null);
    assert.deepEqual(card.chips, []);
    assert.equal(card.media.path, null);
    assert.equal(card.monogram, "SE");
  });

  it("marks closed openings and demonstrations", () => {
    assert.equal(entity(jobCard({ ...job, closedAt: "2026-01-01T00:00:00Z" }, employer)).eyebrow, "Job opening - closed");
    assert.equal(entity(gigCard({ ...gig, closedAt: "2026-01-01T00:00:00Z" }, employer)).eyebrow, "Gig - closed");
    assert.equal(entity(jobCard({ ...job, id: DEMO }, employer)).demo, true);
  });

  it("builds the gig card and is generic when missing", () => {
    const card = entity(gigCard(gig, employer));
    assert.equal(card.eyebrow, "Gig");
    assert.equal(card.detail, "Baner site - Tiling");
    assert.deepEqual(jobCard(null, employer), genericCard());
    assert.deepEqual(gigCard(undefined, employer), genericCard());
  });
});

describe("journalCard", () => {
  const journal: OgJournal = {
    id: LIVE,
    title: "Villa renovation, week by week",
    coverMedia: "journals/cover.jpg",
    projectType: "residential_renovation",
    city: "Pune",
    region: "Maharashtra",
    status: "published",
    visibility: "public",
    moderationStatus: null,
  };

  it("shows a published public journal", () => {
    const card = entity(journalCard(journal));
    assert.equal(card.eyebrow, "Site journal");
    assert.equal(card.subtitle, "Residential renovation");
    assert.equal(card.detail, "Pune, Maharashtra");
    assert.deepEqual(card.chips, []);
    assert.equal(card.media.shape, "cover");
  });

  it("never exposes unlisted, private, draft or restricted journals", () => {
    for (const hidden of [
      { ...journal, visibility: "unlisted" },
      { ...journal, visibility: "private" },
      { ...journal, status: "draft" },
      { ...journal, status: null },
      { ...journal, moderationStatus: "restricted" },
    ]) {
      assert.equal(journalIsShareable(hidden), false);
      const card = journalCard(hidden);
      assert.deepEqual(card, genericCard());
      assert.equal(JSON.stringify(card).includes("Villa"), false);
    }
  });

  it("labels a public demonstration journal instead of hiding it", () => {
    assert.equal(entity(journalCard({ ...journal, id: DEMO })).demo, true);
  });
});

describe("labels", () => {
  it("uses the full word for demonstration records", () => {
    assert.equal(DEMONSTRATION_LABEL, "Demonstration");
  });
});
