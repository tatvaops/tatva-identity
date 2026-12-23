import assert from "node:assert/strict";
import { test } from "node:test";
import type { PublicProfile } from "@/lib/types/identity";
import {
  EMPTY_TALLY,
  SPECIMEN_LIVE_MIN_EVIDENCE,
  buildSpecimen,
  credentialLapsed,
  pickSpecimen,
  rungTotals,
  specimenMedia,
  specimenRows,
  summariseSpecimenEvidence,
  type SpecimenCandidate,
  type SpecimenEvidence,
  type SpecimenTally,
} from "./specimen";

const NOW = Date.parse("2026-12-22T00:00:00Z");

const LIVE_A = "5f0c7a52-1d4e-4c2b-9a77-0f6b1e2d3c4a";
const LIVE_B = "7b1d8e63-2e5f-4d3c-8b88-1a7c2f3e4d5b";
const DEMO_ADITI = "a0000000-0000-4000-8000-000000000011";
const DEMO_RAMESH = "a0000000-0000-4000-8000-000000000012";
const DEMO_P1 = "a0000000-0000-4000-8000-000000000001";
const BULK = "b2100000-0000-4000-8000-00000000001e";
const PROJECT_LIVE = "9c2e9f74-3f60-4e4d-9c99-2b8d3a4f5e6c";
const PROJECT_DEMO = "c0000000-0000-4000-8000-000000000001";

function person(id: string, overrides: Partial<PublicProfile> = {}): PublicProfile {
  return {
    id,
    handle: `handle-${id.slice(0, 4)}`,
    fullName: "Test Person",
    headline: null,
    about: null,
    avatarPath: null,
    coverPath: null,
    occupationMode: "white_collar",
    professionalTitle: null,
    classification: null,
    workerPassportId: null,
    currentOrganisationId: null,
    city: "Pune",
    state: null,
    country: "India",
    locality: null,
    languages: [],
    preferredWorkLocations: [],
    workPreference: null,
    availabilityStatus: "not_looking",
    willingToRelocate: false,
    willingToTravel: false,
    arrangement: "on_site",
    preferredRoles: [],
    preferredCities: [],
    website: null,
    emailVisibleTo: "none",
    aboutVisibleTo: "public",
    locationVisibleTo: "public",
    availabilityVisibleTo: "public",
    connectionsVisibleTo: "public",
    activityVisibleTo: "public",
    projectsVisibleTo: "public",
    experienceVisibleTo: "public",
    yearsExperience: null,
    specialisation: null,
    industriesServed: [],
    professionalInterests: [],
    identityVerified: false,
    employmentVerified: false,
    tradeVerified: false,
    ...overrides,
  };
}

function evidence(tally: Partial<SpecimenTally> = {}, media: Partial<SpecimenEvidence> = {}): SpecimenEvidence {
  return { tally: { ...EMPTY_TALLY, ...tally }, projectCovers: [], workPhotos: [], ...media };
}

function candidate(profile: PublicProfile, tally: Partial<SpecimenTally> = {}, media: Partial<SpecimenEvidence> = {}): SpecimenCandidate {
  return { profile, evidence: evidence(tally, media) };
}

const LINKS = { href: "/professionals/x", qrUrl: "https://example.test/professionals/x", qrSvg: null };

/* ---------------------------------------------------------------- Rows */

test("a professional's rows count only what the professional page shows, strongest part first", () => {
  const tally: SpecimenTally = {
    ...EMPTY_TALLY,
    claimedSkills: 6,
    roles: 2,
    credentials: 1,
    endorsedSkills: 1,
    projects: 2,
    verifiedProjects: 1,
    checks: 1,
    // Gig worker evidence is not on a professional page, so it is not counted.
    photos: 9,
    skillFacts: 4,
    verifiedPhotos: 3,
  };
  const rows = specimenRows(tally, "professional");
  assert.deepEqual(
    rows.map((row) => [row.rung, row.label, row.count, row.parts]),
    [
      ["claimed", "Claimed", 9, ["6 skills", "2 roles", "1 credential"]],
      ["evidence_backed", "Evidence-backed", 3, ["2 named projects", "1 endorsed skill"]],
      ["verified", "Verified", 2, ["1 completed check", "1 verified project"]],
    ],
  );
});

test("a gig worker's rows count work photos and the skill passport, never projects or credentials", () => {
  const tally: SpecimenTally = {
    ...EMPTY_TALLY,
    claimedSkills: 1,
    skillFacts: 2,
    roles: 1,
    photos: 3,
    verifiedPhotos: 1,
    projects: 5,
    credentials: 4,
    verifiedCredentials: 2,
  };
  const rows = specimenRows(tally, "gig_worker");
  assert.deepEqual(rows[0]?.parts, ["1 skill", "2 trade skills", "1 role", "3 work photos"]);
  assert.equal(rows[0]?.count, 7);
  assert.equal(rows[1]?.count, 0);
  assert.deepEqual(rows[1]?.parts, []);
  assert.deepEqual(rows[2]?.parts, ["1 verified work photo"]);
  assert.deepEqual(rungTotals(tally, "gig_worker"), { claimed: 7, evidence_backed: 0, verified: 1 });
});

/* ------------------------------------------------------------- Evidence */

test("credentialLapsed: expired, revoked or past the expiry date", () => {
  assert.equal(credentialLapsed("revoked", null, NOW), true);
  assert.equal(credentialLapsed("expired", "2030-01-01", NOW), true);
  assert.equal(credentialLapsed("verified", "2026-12-01", NOW), true);
  assert.equal(credentialLapsed("verified", "2027-06-30", NOW), false);
  assert.equal(credentialLapsed("self_declared", null, NOW), false);
  assert.equal(credentialLapsed("verified", "not a date", NOW), false);
});

test("live evidence is sorted onto the three rungs; lapsed credentials and hidden projects are left out", () => {
  const result = summariseSpecimenEvidence(
    [LIVE_A],
    {
      skills: [
        { id: "s1", profile_id: LIVE_A, verification_level: "self_declared" },
        { id: "s2", profile_id: LIVE_A, verification_level: "community_endorsed" },
        { id: "s3", profile_id: LIVE_A, verification_level: "employer_verified" },
        { id: "s3", profile_id: LIVE_A, verification_level: "employer_verified" },
        { id: "s4", profile_id: LIVE_A, verification_level: null },
      ],
      facts: [{ id: "f1", profile_id: LIVE_A, skill_name: "Site carpentry" }],
      roles: [
        { id: "r1", profile_id: LIVE_A, source: "self_declared" },
        { id: "r2", profile_id: LIVE_A, source: "organisation_verified" },
      ],
      credentials: [
        { id: "c1", profile_id: LIVE_A, verification_state: "verified", expiry_date: null },
        { id: "c2", profile_id: LIVE_A, verification_state: "pending", expiry_date: null },
        { id: "c3", profile_id: LIVE_A, verification_state: "verified", expiry_date: "2025-01-01" },
        { id: "c4", profile_id: LIVE_A, verification_state: "revoked", expiry_date: null },
      ],
      projects: [
        { profile_id: LIVE_A, project_id: PROJECT_LIVE, network_projects: { id: PROJECT_LIVE, verified: true, name: "Tower A", cover_image_url: "projects/a.jpg" } },
        // The same project twice (two roles on it) counts once.
        { profile_id: LIVE_A, project_id: PROJECT_LIVE, network_projects: [{ id: PROJECT_LIVE, verified: false }] },
        // A demonstration project is not a live member's evidence: it is not counted, and its (stock) cover is not their work.
        { profile_id: LIVE_A, project_id: PROJECT_DEMO, network_projects: { id: PROJECT_DEMO, verified: true, name: "Demo hall", cover_image_url: "https://images.unsplash.com/photo-1" } },
        // A project the visitor cannot see came back without its embed.
        { profile_id: LIVE_A, project_id: "11111111-2222-4333-8444-555555555555", network_projects: null },
      ],
      photos: [
        { id: "p1", profile_id: LIVE_A, image_url: "work/1.jpg", caption: "Wardrobe", supervisor_verified: false, brand_verified: false },
        { id: "p2", profile_id: LIVE_A, image_url: "work/2.jpg", caption: null, supervisor_verified: true, brand_verified: false },
        { id: "p3", profile_id: LIVE_A, image_url: "", caption: null, supervisor_verified: false, brand_verified: "yes" },
      ],
    },
    NOW,
  );
  const live = result[LIVE_A];
  assert.ok(live);
  assert.deepEqual(live.tally, {
    ...EMPTY_TALLY,
    claimedSkills: 2,
    endorsedSkills: 1,
    verifiedSkills: 1,
    skillFacts: 1,
    roles: 1,
    confirmedRoles: 1,
    credentials: 1,
    verifiedCredentials: 1,
    // Tower A counts once, as verified; the demonstration project is left out.
    verifiedProjects: 1,
    photos: 2,
    verifiedPhotos: 1,
  });
  assert.deepEqual(live.projectCovers, [{ src: "projects/a.jpg", alt: "Cover photograph of Tower A" }]);
  assert.deepEqual(
    live.workPhotos.map((photo) => photo.src),
    ["work/2.jpg", "work/1.jpg"],
  );
  assert.equal(live.workPhotos[1]?.alt, "Work photograph: Wardrobe");
});

test("nothing on a demonstration record counts as checked or endorsed", () => {
  const result = summariseSpecimenEvidence(
    [DEMO_ADITI],
    {
      skills: [
        { id: "s1", profile_id: DEMO_ADITI, verification_level: "tatva_verified" },
        { id: "s2", profile_id: DEMO_ADITI, verification_level: "community_endorsed" },
      ],
      roles: [{ id: "r1", profile_id: DEMO_ADITI, source: "organisation_verified" }],
      credentials: [{ id: "c1", profile_id: DEMO_ADITI, verification_state: "verified", expiry_date: null }],
      projects: [{ profile_id: DEMO_ADITI, project_id: PROJECT_LIVE, network_projects: { id: PROJECT_LIVE, verified: true } }],
      photos: [{ id: "p1", profile_id: DEMO_ADITI, image_url: "x.jpg", supervisor_verified: true, brand_verified: true }],
    },
    NOW,
  );
  assert.deepEqual(result[DEMO_ADITI]?.tally, {
    ...EMPTY_TALLY,
    claimedSkills: 2,
    roles: 1,
    credentials: 1,
    projects: 1,
    photos: 1,
  });
});

test("a live member's demonstration project is not evidence; a demonstration person's own still is", () => {
  const demoRow = (owner: string) => ({
    profile_id: owner,
    project_id: PROJECT_DEMO,
    network_projects: { id: PROJECT_DEMO, verified: true, name: "Whitefield campus expansion", cover_image_url: null },
  });
  const result = summariseSpecimenEvidence([LIVE_A, DEMO_ADITI], { projects: [demoRow(LIVE_A), demoRow(DEMO_ADITI)] }, NOW);
  const live = result[LIVE_A];
  assert.ok(live);
  assert.deepEqual(live.tally, EMPTY_TALLY);
  assert.deepEqual(specimenRows(live.tally, "professional")[1]?.parts, []);
  // On a demonstration record it is listed like the rest of its sample work, and never as checked.
  assert.equal(result[DEMO_ADITI]?.tally.projects, 1);
  assert.equal(result[DEMO_ADITI]?.tally.verifiedProjects, 0);
});

test("peer endorsements are evidence-backed on both passports, each counted once", () => {
  const result = summariseSpecimenEvidence(
    [LIVE_A],
    {
      skills: [{ id: "s1", profile_id: LIVE_A, verification_level: "community_endorsed" }],
      endorsements: [
        { id: "e1", profile_id: LIVE_A },
        { id: "e1", profile_id: LIVE_A },
        { id: "e2", profile_id: LIVE_B },
        { profile_id: null },
      ],
    },
    NOW,
  );
  const live = result[LIVE_A];
  assert.ok(live);
  assert.equal(live.tally.endorsements, 1);
  for (const kind of ["professional", "gig_worker"] as const) {
    const backed = specimenRows(live.tally, kind)[1];
    assert.equal(backed?.count, 2);
    assert.deepEqual(backed?.parts, ["1 endorsed skill", "1 endorsement"]);
  }
});

test("rows for people who were not asked about, and rows of unknown shape, are ignored", () => {
  const result = summariseSpecimenEvidence(
    [LIVE_A, LIVE_A],
    {
      skills: [{ id: "s1", profile_id: LIVE_B, verification_level: "employer_verified" }, null, "junk", 7, [1, 2]],
      roles: [{ id: "r1", source: "self_declared" }],
    },
    NOW,
  );
  assert.deepEqual(Object.keys(result), [LIVE_A]);
  assert.deepEqual(result[LIVE_A]?.tally, EMPTY_TALLY);
});

/* ------------------------------------------------------------------ Pick */

test("a live passport with enough evidence leads, ahead of every demonstration person", () => {
  const live = candidate(person(LIVE_A, { fullName: "Kiran Live" }), { projects: 2, verifiedSkills: 1 });
  const demo = candidate(person(DEMO_ADITI, { fullName: "Aditi Menon" }), { projects: 2, claimedSkills: 9 });
  assert.equal(pickSpecimen([demo, live]), live);
});

test("below the live threshold the curated demonstration person is shown instead", () => {
  const thin = candidate(person(LIVE_A, { fullName: "Kiran Live" }), {
    projects: SPECIMEN_LIVE_MIN_EVIDENCE - 1,
    claimedSkills: 20,
  });
  const demo = candidate(person(DEMO_ADITI, { fullName: "Aditi Menon" }), { projects: 1 });
  assert.equal(pickSpecimen([thin, demo]), demo);
  // Profile checks count toward the threshold.
  const checked = candidate(person(LIVE_A, { fullName: "Kiran Live", identityVerified: true }), {
    projects: SPECIMEN_LIVE_MIN_EVIDENCE - 1,
  });
  assert.equal(pickSpecimen([checked, demo]), checked);
});

test("filler, unnamed accounts, missing handles and empty records never qualify", () => {
  const bulk = candidate(person(BULK, { fullName: "Demonstration studio 3 — Pune" }), { projects: 5 });
  const unnamed = candidate(person(DEMO_P1, { fullName: "New professional" }), { projects: 5 });
  const noHandle = candidate(person(DEMO_RAMESH, { fullName: "Ramesh Kulkarni", handle: "  " }), { projects: 5 });
  const empty = candidate(person(DEMO_ADITI, { fullName: "Aditi Menon" }));
  assert.equal(pickSpecimen([bulk, unnamed, noHandle, empty]), null);
  assert.equal(pickSpecimen([]), null);
});

test("ties break on evidence, then a photo, then claims, then the name", () => {
  const ananya = candidate(person(DEMO_P1, { fullName: "Ananya Iyer" }), { projects: 1, claimedSkills: 3 });
  const aditi = candidate(person(DEMO_ADITI, { fullName: "Aditi Menon" }), { projects: 2, claimedSkills: 1 });
  assert.equal(pickSpecimen([ananya, aditi]), aditi);

  const withPhoto = candidate(person(DEMO_P1, { fullName: "Zara Photo", avatarPath: "avatars/z.jpg" }), { projects: 1 });
  const moreClaims = candidate(person(DEMO_RAMESH, { fullName: "Amit Claims" }), { projects: 1, claimedSkills: 8 });
  assert.equal(pickSpecimen([moreClaims, withPhoto]), withPhoto);

  const b = candidate(person(DEMO_RAMESH, { fullName: "Bina" }), { projects: 1 });
  const a = candidate(person(DEMO_P1, { fullName: "anil" }), { projects: 1 });
  assert.equal(pickSpecimen([b, a]), a);
});

/* ----------------------------------------------------------------- Build */

test("a demonstration specimen shows no photos and no checks, whatever its rows say", () => {
  const specimen = buildSpecimen(
    candidate(person(DEMO_RAMESH, { fullName: " Ramesh Kulkarni ", occupationMode: "blue_collar", tradeVerified: true }), { photos: 3, skillFacts: 1 }, {
      workPhotos: [{ src: "stock.jpg", alt: "Work photograph" }],
    }),
    LINKS,
  );
  assert.equal(specimen.demo, true);
  assert.equal(specimen.kind, "gig_worker");
  assert.equal(specimen.name, "Ramesh Kulkarni");
  assert.deepEqual(specimen.photos, []);
  assert.equal(specimen.rows[2]?.count, 0);
  assert.deepEqual(specimen.rows[0]?.parts, ["1 trade skill", "3 work photos"]);
});

test("a live specimen carries its checks, up to three photos, and a city only when public", () => {
  const photos = ["1", "2", "3", "4"].map((n) => ({ src: `work/${n}.jpg`, alt: "Work photograph" }));
  const live = buildSpecimen(
    candidate(
      person(LIVE_A, {
        fullName: "Kiran Live",
        occupationMode: "contractor",
        identityVerified: true,
        tradeVerified: true,
        locationVisibleTo: "connections",
        headline: `  ${"Long headline ".repeat(12)}  `,
      }),
      { photos: 2, verifiedPhotos: 2 },
      { workPhotos: photos, projectCovers: [{ src: "cover.jpg", alt: "Cover" }] },
    ),
    LINKS,
  );
  assert.equal(live.demo, false);
  assert.equal(live.city, null);
  assert.deepEqual(
    live.photos.map((photo) => photo.src),
    ["work/1.jpg", "work/2.jpg", "work/3.jpg"],
  );
  assert.deepEqual(live.rows[2]?.parts, ["2 completed checks", "2 verified work photos"]);
  assert.ok(live.line && live.line.length <= 120 && live.line.endsWith("…"));

  const professional = buildSpecimen(candidate(person(LIVE_B, { fullName: "Pro", headline: "Site engineer" }), { projects: 3 }, {
    projectCovers: [{ src: "cover.jpg", alt: "Cover" }],
    workPhotos: photos,
  }), LINKS);
  assert.equal(professional.city, "Pune");
  assert.equal(professional.line, "Site engineer");
  assert.deepEqual(professional.photos, [{ src: "cover.jpg", alt: "Cover" }]);
});

/* ----------------------------------------------------------------- Media */

const STORAGE = "https://abc.supabase.co/storage/v1/object/public/identity-public";
const STOCK = "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&w=400";

test("only uploaded files are shown: storage paths and storage links, never stock or outside links", () => {
  assert.equal(specimenMedia("avatars/u1/a.jpg"), "avatars/u1/a.jpg");
  assert.equal(specimenMedia(`  ${STORAGE}/work/u1/1.jpg  `), `${STORAGE}/work/u1/1.jpg`);
  assert.equal(specimenMedia(STOCK), null);
  assert.equal(specimenMedia("https://example.com/photo.jpg"), null);
  assert.equal(specimenMedia("//images.unsplash.com/photo-1"), null);
  assert.equal(specimenMedia("data:image/png;base64,AAAA"), null);
  assert.equal(specimenMedia("javascript:alert(1)"), null);
  assert.equal(specimenMedia(`https://user:pw@abc.supabase.co/storage/v1/object/public/identity-public/a.jpg`), null);
  assert.equal(specimenMedia(`${STORAGE}/`), null);
  assert.equal(specimenMedia("   "), null);
  assert.equal(specimenMedia(null), null);
  assert.equal(specimenMedia(42), null);
});

test("a seeded stock portrait gives way to the initials, and stock work photos are left out", () => {
  const demo = buildSpecimen(
    candidate(person(DEMO_ADITI, { fullName: "Aditi Menon", avatarPath: STOCK }), { projects: 2 }),
    LINKS,
  );
  assert.equal(demo.avatarPath, null);

  const uploaded = buildSpecimen(candidate(person(DEMO_ADITI, { fullName: "Aditi Menon", avatarPath: "avatars/a.jpg" }), { projects: 2 }), LINKS);
  assert.equal(uploaded.avatarPath, "avatars/a.jpg");

  const live = buildSpecimen(
    candidate(person(LIVE_A, { fullName: "Kiran Live", occupationMode: "contractor", avatarPath: `${STORAGE}/avatars/k.jpg` }), { photos: 4 }, {
      workPhotos: [
        { src: STOCK, alt: "Work photograph" },
        { src: "work/1.jpg", alt: "Work photograph: Wardrobe" },
        { src: "https://example.com/x.jpg", alt: "Work photograph" },
        { src: `${STORAGE}/work/2.jpg`, alt: "Work photograph" },
      ],
    }),
    LINKS,
  );
  assert.equal(live.avatarPath, `${STORAGE}/avatars/k.jpg`);
  assert.deepEqual(
    live.photos.map((photo) => photo.src),
    ["work/1.jpg", `${STORAGE}/work/2.jpg`],
  );
});

test("a stock portrait does not win a tie over a real photograph", () => {
  const stock = candidate(person(DEMO_P1, { fullName: "Aarav Stock", avatarPath: STOCK }), { projects: 1 });
  const real = candidate(person(DEMO_RAMESH, { fullName: "Zoya Real", avatarPath: "avatars/z.jpg" }), { projects: 1 });
  assert.equal(pickSpecimen([stock, real]), real);
});
