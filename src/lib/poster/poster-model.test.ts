import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { companyPoster, gigPoster, jobPoster, personPoster, verifiedProjectCount } from "@/lib/poster/poster-model";
import type { GigPost, JobPost, Organisation, PublicProfile } from "@/lib/types/identity";

const LIVE_ORG = "3f2b8c1e-9a4d-4c7b-b1e2-5d6f7a8b9c0d";
const LIVE_JOB = "7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";
const LIVE_GIG = "9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d";
const LIVE_PERSON = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const DEMO_ORG = "b2100000-0000-4000-8000-000000000001";

const org = (extra: Partial<Organisation> = {}) =>
  ({
    id: LIVE_ORG,
    slug: "acme-interiors",
    name: "Acme Interiors",
    city: "Pune",
    logoPath: "logos/acme.png",
    coverPath: null,
    passportKind: "service_brand",
    ...extra,
  }) as Organisation;

const job = (extra: Partial<JobPost> = {}) =>
  ({
    id: LIVE_JOB,
    organisationId: LIVE_ORG,
    title: "Site engineer",
    city: "Pune",
    employmentType: "permanent",
    salaryLabel: null,
    closedAt: null,
    createdAt: "2026-12-09T10:00:00Z",
    ...extra,
  }) as JobPost;

const gig = (extra: Partial<GigPost> = {}) =>
  ({
    id: LIVE_GIG,
    organisationId: LIVE_ORG,
    title: "Shuttering carpenters",
    siteName: "Baner tower site",
    trade: "Carpentry",
    payLabel: "\u20b9900 per day",
    duration: "1_week",
    seats: 6,
    closedAt: null,
    createdAt: "2026-12-10T10:00:00Z",
    ...extra,
  }) as GigPost;

const person = (extra: Partial<PublicProfile> = {}) =>
  ({
    id: LIVE_PERSON,
    handle: "asha-rao",
    fullName: "Asha Rao",
    headline: "Interior site supervisor",
    professionalTitle: null,
    avatarPath: "avatars/asha.jpg",
    occupationMode: "white_collar",
    city: "Pune",
    state: "Maharashtra",
    about: null,
    locality: null,
    preferredWorkLocations: [],
    preferredRoles: [],
    preferredCities: [],
    availabilityStatus: "open",
    aboutVisibleTo: "public",
    locationVisibleTo: "public",
    availabilityVisibleTo: "public",
    identityVerified: false,
    employmentVerified: false,
    tradeVerified: false,
    ...extra,
  }) as PublicProfile;

describe("job poster", () => {
  it("prints only what the listing holds", () => {
    const poster = jobPoster(job(), org());
    assert.ok(poster);
    assert.equal(poster.title, "Site engineer");
    assert.equal(poster.organisationName, "Acme Interiors");
    assert.equal(poster.logoPath, "logos/acme.png");
    assert.equal(poster.path, `/jobs/${LIVE_JOB}`);
    assert.equal(poster.demo, false);
    // No pay label on the listing: no pay row, nothing estimated.
    assert.deepEqual(poster.facts, [
      { label: "Location", value: "Pune" },
      { label: "Job type", value: "Permanent" },
      { label: "Posted", value: "9 Dec 2026" },
    ]);
  });

  it("adds the pay row when the listing states pay", () => {
    const poster = jobPoster(job({ salaryLabel: "\u20b94\u20136 LPA" }), org());
    assert.deepEqual(poster?.facts[1], { label: "Pay", value: "\u20b94\u20136 LPA" });
  });

  it("leaves out seed filler values, as the listing page does", () => {
    const poster = jobPoster(job({ salaryLabel: "Demonstration band" }), org());
    assert.deepEqual(poster?.facts.map((item) => item.label), ["Location", "Job type", "Posted"]);
    const gigFiller = gigPoster(gig({ payLabel: "Demonstration pay label", siteName: "Demonstration site" }), org());
    assert.equal(gigFiller?.facts.some((item) => /demonstration/i.test(item.value)), false);
    assert.equal(gigFiller?.facts.some((item) => item.label === "Pay" || item.label === "Site"), false);
  });

  it("uses the monogram the public page shows", () => {
    // Organisation tiles take the first two words; people take first and last name.
    assert.equal(jobPoster(job(), org({ name: "Demonstration materials 30 \u2014 Facade" }))?.monogram, "DM");
    assert.equal(gigPoster(gig(), org({ name: "Coastal Grid Erectors" }))?.monogram, "CG");
    assert.equal(personPoster(person({ fullName: "Asha Devi Rao" }))?.monogram, "AR");
  });

  it("prints pay exactly as stated or not at all", () => {
    const whole = jobPoster(job({ salaryLabel: "\u20b945,000 \u2013 \u20b960,000 per month + site allowance + PF" }), org());
    assert.equal(whole?.facts[1]?.value, "\u20b945,000 \u2013 \u20b960,000 per month + site allowance + PF");
    assert.equal(jobPoster(job({ salaryLabel: "\u20b9800/day \u2192 \u20b91000" }), org())?.facts[1]?.value, "\u20b9800/day \u2192 \u20b91000");
    // Part of the label cannot be drawn: no pay row, rather than an altered amount.
    const partial = jobPoster(job({ salaryLabel: "AED 3000 \u062f.\u0625" }), org());
    assert.deepEqual(partial?.facts.map((item) => item.label), ["Location", "Job type", "Posted"]);
    assert.deepEqual(gigPoster(gig({ payLabel: "\u20b9800 \u092a\u094d\u0930\u0924\u093f \u0926\u093f\u0928" }), org())?.facts.map((item) => item.label), [
      "Site",
      "Work type",
      "Posted",
    ]);
  });

  it("tidies a title that mixes scripts, and has no poster for a title it cannot draw at all", () => {
    const hindi = "\u0930\u093e\u091c\u092e\u093f\u0938\u094d\u0924\u094d\u0930\u0940";
    assert.equal(jobPoster(job({ title: `Mason (${hindi}) \u2013 \u0938\u093e\u0907\u091f` }), org())?.title, "Mason");
    assert.equal(jobPoster(job({ title: hindi }), org()), null);
    // A place that cannot be drawn is left out, not printed in part.
    assert.deepEqual(jobPoster(job({ city: "\u092a\u0941\u0923\u0947" }), org())?.facts.map((item) => item.label), ["Job type", "Posted"]);
  });

  it("refuses closed, employer-less and untitled listings", () => {
    assert.equal(jobPoster(job({ closedAt: "2026-12-10T00:00:00Z" }), org()), null);
    assert.equal(jobPoster(job(), null), null);
    assert.equal(jobPoster(job({ title: "  " }), org()), null);
    assert.equal(jobPoster(null, org()), null);
  });

  it("labels demonstration records from either id", () => {
    assert.equal(jobPoster(job({ id: "f2100000-0000-4000-8000-000000000001" }), org())?.demo, true);
    assert.equal(jobPoster(job(), org({ id: DEMO_ORG }))?.demo, true);
    assert.equal(jobPoster(job({ id: "a0000000-0000-4000-8000-000000000001" }), org())?.demo, true);
  });
});

describe("gig poster", () => {
  it("prints site, pay, work type and date", () => {
    const poster = gigPoster(gig(), org());
    assert.ok(poster);
    assert.equal(poster.path, `/gigs/${LIVE_GIG}`);
    assert.deepEqual(poster.facts, [
      { label: "Site", value: "Baner tower site" },
      { label: "Pay", value: "\u20b9900 per day" },
      { label: "Work type", value: "Carpentry - 1 week" },
      { label: "Posted", value: "10 Dec 2026" },
    ]);
  });

  it("refuses closed and filled gigs", () => {
    assert.equal(gigPoster(gig({ closedAt: "2026-12-11T00:00:00Z" }), org()), null);
    assert.equal(gigPoster(gig({ seats: 0 }), org()), null);
    assert.ok(gigPoster(gig({ seats: null }), org()));
  });
});

describe("company poster", () => {
  it("lists open roles of this organisation only", () => {
    const poster = companyPoster(
      org(),
      [job(), job({ id: "closed", closedAt: "2026-12-01T00:00:00Z" }), job({ id: "other", organisationId: "someone-else" })],
      [gig(), gig({ id: "full", seats: 0 })],
    );
    assert.ok(poster);
    assert.deepEqual(
      poster.roles.map((role) => [role.kind, role.title, role.place]),
      [
        ["gig", "Shuttering carpenters", "Baner tower site"],
        ["job", "Site engineer", "Pune"],
      ],
    );
    assert.equal(poster.more, 0);
    assert.equal(poster.path, "/service-brands/acme-interiors");
    assert.equal(poster.demo, false);
  });

  it("is never an empty hiring poster", () => {
    assert.equal(companyPoster(org(), [], []), null);
    assert.equal(companyPoster(org(), [job({ closedAt: "2026-12-01T00:00:00Z" })], [gig({ seats: 0 })]), null);
    assert.equal(companyPoster(null, [job()], []), null);
  });

  it("caps the list at five and counts the rest", () => {
    const jobs = Array.from({ length: 8 }, (_, index) => job({ id: `job-${index}`, title: `Role ${index}` }));
    const poster = companyPoster(org({ passportKind: "other" }), jobs, []);
    assert.equal(poster?.roles.length, 5);
    assert.equal(poster?.more, 3);
    assert.equal(poster?.path, "/companies/acme-interiors");
  });

  it("counts open roles it cannot print instead of hiding them", () => {
    const hindi = "\u0930\u093e\u091c\u092e\u093f\u0938\u094d\u0924\u094d\u0930\u0940";
    const mixed = companyPoster(org(), [job(), job({ id: "h1", title: hindi }), job({ id: "h2", title: hindi })], []);
    assert.deepEqual(mixed?.roles.map((role) => role.title), ["Site engineer"]);
    assert.equal(mixed?.more, 2);
    // Open roles exist, so there is a poster; it states how many and lists none.
    const none = companyPoster(org(), [job({ id: "h1", title: hindi }), job({ id: "h2", title: hindi })], []);
    assert.deepEqual(none?.roles, []);
    assert.equal(none?.more, 2);
  });
});

describe("person poster", () => {
  it("makes no verification claim for an unverified person", () => {
    const poster = personPoster(person(), { verifiedProjects: 0 });
    assert.ok(poster);
    assert.deepEqual(poster.chips, []);
    assert.equal(poster.name, "Asha Rao");
    assert.equal(poster.role, "Interior site supervisor");
    assert.equal(poster.city, "Pune, Maharashtra");
    assert.equal(poster.path, "/professionals/asha-rao");
    assert.equal(poster.demo, false);
  });

  it("shows exactly the true verifications", () => {
    assert.deepEqual(personPoster(person({ identityVerified: true }))?.chips, ["Identity verified"]);
    assert.deepEqual(
      personPoster(person({ identityVerified: true, employmentVerified: true, tradeVerified: true }), { verifiedProjects: 2 })?.chips,
      ["Identity verified", "Employment verified", "2 verified projects"],
    );
    assert.deepEqual(personPoster(person(), { verifiedProjects: 1 })?.chips, ["1 verified project"]);
  });

  it("never counts a verified project for a demonstration person, nor a demonstration project for anyone", () => {
    const live = "3f2b8c1e-7a4d-4e9b-9c2a-5d1e8f7a6b3c";
    const demoPerson = "a0000000-0000-4000-8000-000000000011";
    const projects = [
      { id: "9b1c2d3e-4f5a-4b6c-8d7e-0f1a2b3c4d5e", verified: true },
      { id: "a0000000-0000-4000-8000-000000000012", verified: true },
      { id: "7c8d9e0f-1a2b-4c3d-9e4f-5a6b7c8d9e0f", verified: false },
      { id: "6b7c8d9e-0f1a-4b2c-8d3e-4f5a6b7c8d9e", verified: null },
    ];
    assert.equal(verifiedProjectCount(live, projects), 1);
    assert.equal(verifiedProjectCount(demoPerson, projects), 0);
    assert.equal(verifiedProjectCount(live, []), 0);
  });

  it("hides the city when the person does not show location publicly", () => {
    assert.equal(personPoster(person({ locationVisibleTo: "connections" }))?.city, null);
  });

  it("routes gig workers to their own page and labels demonstration people", () => {
    assert.equal(personPoster(person({ occupationMode: "blue_collar" }))?.path, "/gig-workers/asha-rao");
    assert.equal(personPoster(person({ id: "a0000000-0000-4000-8000-000000000011" }))?.demo, true);
  });

  it("falls back to the handle for a name the font cannot draw, and refuses nameless records", () => {
    assert.equal(personPoster(person({ fullName: "\u0930\u093e\u091c" }))?.name, "asha-rao");
    assert.equal(personPoster(person({ fullName: "", handle: "" })), null);
    assert.equal(personPoster(null), null);
  });
});
