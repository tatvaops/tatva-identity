import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import {
  BADGE_UNVERIFIED_LINE,
  badgeAccessibleLabel,
  badgeCompactStatus,
  badgeStatusLine,
  companyVerifications,
  embedCompanyFromOrganisation,
  embedPersonFromProfile,
  isEmbedDemoRecord,
  monogram,
  personVerifications,
} from "@/lib/embed/subject";
import type { PublicProfile } from "@/lib/types/identity";

const LIVE_ID = "3f2b8c1e-7a4d-4e9b-9c2a-5d1e8f7a6b3c";
const DEMO_ID = "a0000000-0000-4000-8000-000000000001";

function profile(overrides: Partial<PublicProfile> = {}): PublicProfile {
  return {
    id: LIVE_ID,
    handle: "asha-rao",
    fullName: "Asha Rao",
    headline: "Site engineer",
    about: null,
    avatarPath: "avatars/asha.jpg",
    occupationMode: "white_collar",
    professionalTitle: null,
    city: "Pune",
    state: "Maharashtra",
    locality: null,
    preferredWorkLocations: [],
    preferredRoles: [],
    preferredCities: [],
    aboutVisibleTo: "public",
    locationVisibleTo: "public",
    availabilityVisibleTo: "public",
    identityVerified: false,
    employmentVerified: false,
    tradeVerified: false,
    ...overrides,
  } as PublicProfile;
}

describe("verification labels", () => {
  it("lists only the flags that are literally true", () => {
    assert.deepEqual(personVerifications({ identityVerified: true, employmentVerified: false, tradeVerified: true }), [
      "Identity verified",
      "Trade verified",
    ]);
    assert.deepEqual(companyVerifications({ gstVerified: true, kycVerified: true }), ["GST verified", "KYC verified"]);
  });

  it("treats missing, null and truthy non-boolean values as not verified", () => {
    assert.deepEqual(personVerifications({}), []);
    assert.deepEqual(personVerifications({ identityVerified: "true", employmentVerified: 1, tradeVerified: null }), []);
    assert.deepEqual(companyVerifications({ gstVerified: undefined, kycVerified: "yes" }), []);
  });
});

describe("status lines", () => {
  it("never mention verification when nothing is verified", () => {
    assert.equal(badgeStatusLine([]), BADGE_UNVERIFIED_LINE);
    assert.equal(badgeCompactStatus([]), BADGE_UNVERIFIED_LINE);
    assert.doesNotMatch(BADGE_UNVERIFIED_LINE, /verif/i);
    assert.doesNotMatch(badgeAccessibleLabel({ name: "Asha Rao", verifications: [], demo: false }), /verif/i);
  });

  it("join the true verifications", () => {
    assert.equal(badgeStatusLine(["Identity verified", "Employment verified"]), "Identity verified · Employment verified");
    assert.equal(badgeCompactStatus(["Identity verified"]), "Identity verified");
    assert.equal(badgeCompactStatus(["Identity verified", "Employment verified", "Trade verified"]), "Identity verified +2");
  });

  it("label demonstration records in the accessible name", () => {
    assert.match(badgeAccessibleLabel({ name: "Demo Co", verifications: ["GST verified"], demo: true }), /\(Demo record\)$/);
    assert.doesNotMatch(badgeAccessibleLabel({ name: "Real Co", verifications: ["GST verified"], demo: false }), /Demo/);
  });
});

describe("embedPersonFromProfile", () => {
  it("maps the public fields and the canonical page", () => {
    const subject = embedPersonFromProfile(profile({ identityVerified: true }));
    assert.equal(subject.kind, "person");
    assert.equal(subject.key, "asha-rao");
    assert.equal(subject.name, "Asha Rao");
    assert.equal(subject.role, "Site engineer");
    assert.equal(subject.city, "Pune");
    assert.equal(subject.imagePath, "avatars/asha.jpg");
    assert.deepEqual(subject.verifications, ["Identity verified"]);
    assert.equal(subject.demo, false);
    assert.equal(subject.path, "/professionals/asha-rao");
  });

  it("sends trade workers to their own directory", () => {
    assert.equal(embedPersonFromProfile(profile({ occupationMode: "blue_collar" })).path, "/gig-workers/asha-rao");
  });

  it("drops the city when location is not public", () => {
    assert.equal(embedPersonFromProfile(profile({ locationVisibleTo: "connections" })).city, null);
  });

  it("marks demonstration records and has no image when none is stored", () => {
    const subject = embedPersonFromProfile(profile({ id: DEMO_ID, avatarPath: null, headline: "  " }));
    assert.equal(subject.demo, true);
    assert.equal(subject.imagePath, null);
    assert.equal(subject.role, null);
  });
});

describe("embedCompanyFromOrganisation", () => {
  const org = {
    id: LIVE_ID,
    slug: "acme-interiors",
    name: "Acme Interiors",
    tagline: "Turnkey office fit-outs",
    industry: "Interiors",
    city: "Bengaluru",
    logoPath: null,
    passportKind: "service_brand" as const,
  };

  it("maps the organisation and its true verifications", () => {
    const subject = embedCompanyFromOrganisation(org, { gstVerified: true, kycVerified: false });
    assert.equal(subject.kind, "company");
    assert.equal(subject.path, "/service-brands/acme-interiors");
    assert.equal(subject.role, "Turnkey office fit-outs");
    assert.deepEqual(subject.verifications, ["GST verified"]);
  });

  it("claims nothing when the flags were not loaded", () => {
    assert.deepEqual(embedCompanyFromOrganisation(org).verifications, []);
    assert.equal(embedCompanyFromOrganisation({ ...org, passportKind: "other" }).path, "/companies/acme-interiors");
  });
});

describe("isEmbedDemoRecord", () => {
  it("covers both seed id conventions", () => {
    assert.equal(isEmbedDemoRecord(DEMO_ID), true);
    assert.equal(isEmbedDemoRecord("b2100000-0000-4000-8000-00000000001f"), true);
    assert.equal(isEmbedDemoRecord("B2200000-0000-4000-8000-0000000000A1"), true);
    assert.equal(embedCompanyFromOrganisation({
      id: "b2100000-0000-4000-8000-00000000001f",
      slug: "demo-net-company-31",
      name: "Demonstration contractor 31",
      tagline: null,
      industry: null,
      city: null,
      logoPath: null,
      passportKind: "other",
    }).demo, true);
  });
  it("leaves live records unlabelled", () => {
    assert.equal(isEmbedDemoRecord(LIVE_ID), false);
    for (let i = 0; i < 2000; i += 1) assert.equal(isEmbedDemoRecord(randomUUID()), false);
    for (const id of ["", null, undefined, "-0000-4000-8000-"]) assert.equal(isEmbedDemoRecord(id), false, String(id));
  });
});

describe("monogram", () => {
  it("uses up to two initials", () => {
    assert.equal(monogram("Asha Rao"), "AR");
    assert.equal(monogram("asha middle rao"), "AR");
    assert.equal(monogram("Acme"), "AC");
    assert.equal(monogram("   "), "?");
  });

  it("uses a company's first two words, like its tile on the site", () => {
    assert.equal(monogram("Coastal Grid Erectors", "company"), "CG");
    assert.equal(monogram("Demonstration contractor 35 \u2014 Pune", "company"), "DC");
    assert.equal(monogram("Acme", "company"), "AC");
    assert.equal(monogram("\u0928\u093f\u0930\u094d\u092e\u093e\u0923 \u0915\u0902\u092a\u0928\u0940", "company"), "\u0928\u0915");
    assert.equal(monogram(" \u2014 ", "company"), "?");
  });
});
