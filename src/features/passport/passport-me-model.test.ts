import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  needsYouItems,
  passportStrengthFor,
  pendingCheckKinds,
  progressUnavailable,
  sectionCounts,
} from "./passport-me-model";
import type { PassportMeData, Read } from "./passport-me-data";
import { passportProgress } from "@/lib/domain/passport-strength";
import { passportSectionSummaries } from "@/lib/domain/passport-ui-helpers";
import type { Experience, ProfileCertification, PublicProfile } from "@/lib/types/identity";

const NOW = new Date("2026-12-22T09:00:00Z");

const ok = <T,>(data: T[]): Read<T[]> => ({ data, failed: false });
const failed = <T,>(): Read<T[]> => ({ data: [], failed: true });

function profile(overrides: Partial<PublicProfile> = {}): PublicProfile {
  return {
    id: "p1",
    handle: "u-1111aaaa2222",
    fullName: "Asha Patil",
    headline: "Site engineer",
    about: null,
    avatarPath: null,
    coverPath: null,
    occupationMode: "professional",
    city: "Pune",
    state: null,
    availabilityStatus: "open_to_jobs",
    languages: [],
    identityVerified: true,
    employmentVerified: false,
    tradeVerified: false,
    ...overrides,
  } as unknown as PublicProfile;
}

function role(id: string, source: Experience["source"]): Experience {
  return {
    id,
    profileId: "p1",
    title: `Role ${id}`,
    organisationId: null,
    organisationNameText: "Shree Builders",
    locationLabel: null,
    startDate: "2024-01-01",
    endDate: null,
    isCurrent: true,
    source,
    responsibilities: [],
  };
}

function credential(id: string, expiryDate: string | null, state: ProfileCertification["verificationState"] = "self_declared"): ProfileCertification {
  return {
    id,
    name: `Credential ${id}`,
    issuer: "NSDC",
    issueDate: null,
    expiryDate,
    credentialIdPublic: null,
    verificationState: state,
    category: "certification",
  };
}

function data(overrides: Partial<PassportMeData> = {}): PassportMeData {
  return {
    experiences: ok([role("r1", "self_declared"), role("r2", "organisation_verified")]),
    skills: ok([]),
    certifications: ok([]),
    projects: ok([]),
    recommendations: ok([]),
    education: ok([]),
    services: ok([]),
    evidence: ok([]),
    portfolio: ok([]),
    facts: ok([]),
    requests: ok([]),
    mentions: [],
    checkRequests: [],
    documentCount: null,
    tatva: null,
    ...overrides,
  };
}

describe("passport me: progress", () => {
  it("reads the same rows the page lists, with employer-confirmed roles counted", () => {
    const strength = passportStrengthFor(profile(), data());
    const employment = strength.components.find((item) => item.id === "employment");
    assert.equal(employment?.detail, "2 roles · 1 employer confirmed");
    // No photo: identity is a gap even though the identity check is on record.
    const progress = passportProgress(strength);
    assert.equal(progress.next?.id, "identity");
    assert.equal(progress.next?.action?.label, "Add a photo");
  });

  it("is unavailable when a list that counts could not be read, and not for optional ones", () => {
    assert.equal(progressUnavailable(data()), false);
    assert.equal(progressUnavailable(data({ skills: failed() })), true);
    assert.equal(progressUnavailable(data({ certifications: failed() })), true);
    assert.equal(progressUnavailable(data({ recommendations: failed(), education: failed() })), false);
  });
});

describe("passport me: section counts", () => {
  it("keeps a failed read apart from an empty list", () => {
    const counts = sectionCounts(profile(), data({ skills: failed(), recommendations: failed() }), NOW, { expiryAlerts: true });
    assert.equal(counts.skills, null);
    assert.equal(counts.references, null);
    assert.deepEqual(counts.roles, { total: 2, employerConfirmed: 1 });
    assert.equal(counts.education, 0);
    const summaries = passportSectionSummaries(counts);
    assert.equal(summaries.find((item) => item.id === "skills")?.unavailable, true);
    assert.equal(summaries.find((item) => item.id === "education")?.empty, true);
  });

  it("drops the evidence count when any of its three lists failed", () => {
    const photo = {
      id: "w1",
      image_url: "https://example.invalid/w1.jpg",
      caption: null,
      work_category: null,
      location: null,
      supervisor_verified: true,
      brand_verified: false,
    };
    assert.equal(sectionCounts(profile(), data({ facts: failed() }), NOW, { expiryAlerts: true }).evidence, null);
    assert.deepEqual(sectionCounts(profile(), data({ portfolio: ok([photo]) }), NOW, { expiryAlerts: true }).evidence, {
      photos: 1,
      siteSkills: 0,
      items: 0,
      verified: 1,
    });
  });

  it("counts checks on record and requests still waiting, once per kind", () => {
    const requests = [
      { id: "c1", kind: "employment", status: "pending", createdAt: "2026-12-01T00:00:00Z", note: null },
      { id: "c2", kind: "employment", status: "pending", createdAt: "2026-11-01T00:00:00Z", note: null },
      // Identity is already verified, so a stale pending row does not count as "in review".
      { id: "c3", kind: "identity", status: "pending", createdAt: "2026-10-01T00:00:00Z", note: null },
      { id: "c4", kind: "trade", status: "declined", createdAt: "2026-09-01T00:00:00Z", note: "Photo was unclear" },
    ];
    assert.deepEqual(pendingCheckKinds(requests), ["employment", "identity"]);
    const counts = sectionCounts(profile(), data({ checkRequests: requests }), NOW, { expiryAlerts: true });
    assert.deepEqual(counts.checks, { complete: 1, total: 3, inReview: 1 });
  });

  it("only counts expired and expiring credentials while renewal alerts are on", () => {
    const certifications = ok([credential("a", "2026-12-01"), credential("b", "2027-01-10"), credential("c", "2029-01-01", "verified")]);
    const on = sectionCounts(profile(), data({ certifications }), NOW, { expiryAlerts: true });
    assert.deepEqual(on.credentials, { total: 3, expired: 1, expiring: 1, verified: 1 });
    const off = sectionCounts(profile(), data({ certifications }), NOW, { expiryAlerts: false });
    assert.deepEqual(off.credentials, { total: 3, expired: 0, expiring: 0, verified: 1 });
  });
});

describe("passport me: needs you", () => {
  const mention = {
    id: "m1",
    roleTitle: "Site engineer",
    project: { id: "pr1", slug: "riverside-towers", name: "Riverside Towers", city: "Pune" },
    organisation: { name: "Shree Builders", slug: "shree-builders" },
  };
  const request = {
    id: "q1",
    createdAt: "2026-12-20T10:00:00Z",
    requester: profile({ id: "p2", handle: "ravi-kumar", fullName: "Ravi Kumar", occupationMode: "blue_collar" } as Partial<PublicProfile>),
  };

  it("lists mentions, then requests, then renewals", () => {
    const items = needsYouItems(
      data({ mentions: [mention], requests: ok([request]), certifications: ok([credential("a", "2026-12-01")]) }),
      NOW,
      { expiryAlerts: true },
    );
    assert.deepEqual(
      items.map((item) => item.kind),
      ["mention", "request", "renewal"],
    );
    const first = items[0];
    assert.equal(first.kind === "mention" && first.detail, "Role: Site engineer · Pune");
    assert.equal(first.kind === "mention" && first.project.href, "/projects/riverside-towers");
    const second = items[1];
    assert.equal(second.kind === "request" && second.person.name, "Ravi Kumar");
    const third = items[2];
    assert.equal(third.kind === "renewal" && third.phrase, "Expired 21 days ago");
    assert.equal(third.kind === "renewal" && third.expired, true);
    // A self-declared credential opens its own edit window.
    assert.equal(third.kind === "renewal" && third.edit?.kind, "certification");
  });

  it("offers no edit window for a checked credential, and no renewals while alerts are off or unread", () => {
    const checked = needsYouItems(data({ certifications: ok([credential("v", "2027-01-05", "verified")]) }), NOW, { expiryAlerts: true });
    assert.equal(checked.length, 1);
    assert.equal(checked[0].kind === "renewal" && checked[0].edit, null);
    assert.equal(checked[0].kind === "renewal" && checked[0].phrase, "Expires in 14 days");
    assert.equal(needsYouItems(data({ certifications: ok([credential("a", "2026-12-01")]) }), NOW, { expiryAlerts: false }).length, 0);
    assert.equal(needsYouItems(data({ certifications: failed() }), NOW, { expiryAlerts: true }).length, 0);
  });

  it("leaves out a mention's detail line when neither role nor city is known", () => {
    const bare = { ...mention, roleTitle: null, project: { ...mention.project, city: null }, organisation: null };
    const [item] = needsYouItems(data({ mentions: [bare] }), NOW, { expiryAlerts: false });
    assert.equal(item.kind === "mention" && item.detail, null);
    assert.equal(item.kind === "mention" && item.organisation, null);
  });
});
