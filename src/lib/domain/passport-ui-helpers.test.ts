import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  credentialAlertCounts,
  credentialExpiry,
  credentialExpiryAlerts,
  expiryPhrase,
  filterSortDocuments,
  formatBytes,
  isWithinDays,
  labelFromFilename,
  PASSPORT_ME_SECTIONS,
  passportSectionSummaries,
  passportShareIntents,
  resolveMeSection,
  vaultFileKind,
  verificationTracks,
  type SectionCounts,
} from "./passport-ui-helpers";
import type { ProfileCertification } from "@/lib/types/identity";

const NOW = new Date("2026-12-14T10:00:00Z");

function cert(id: string, expiryDate: string | null, verificationState: ProfileCertification["verificationState"] = "verified"): ProfileCertification {
  return {
    id,
    name: id,
    issuer: null,
    issueDate: null,
    expiryDate,
    credentialIdPublic: null,
    verificationState,
    category: "certification",
  };
}

describe("credential expiry", () => {
  it("classifies real dates without inventing anything", () => {
    assert.deepEqual(credentialExpiry(null, NOW), { kind: "no_expiry" });
    assert.deepEqual(credentialExpiry("not a date", NOW), { kind: "invalid_date" });
    assert.deepEqual(credentialExpiry("2026-12-10", NOW), { kind: "expired", daysAgo: 4 });
    assert.deepEqual(credentialExpiry("2026-12-14", NOW), { kind: "expiring", daysLeft: 0 });
    assert.deepEqual(credentialExpiry("2027-01-13", NOW), { kind: "expiring", daysLeft: 30 });
    assert.deepEqual(credentialExpiry("2027-12-14", NOW), { kind: "valid", daysLeft: 365 });
  });

  it("phrases expiry in plain words", () => {
    assert.equal(expiryPhrase({ kind: "expired", daysAgo: 1 }), "Expired 1 day ago");
    assert.equal(expiryPhrase({ kind: "expiring", daysLeft: 0 }), "Expires today");
    assert.equal(expiryPhrase({ kind: "expiring", daysLeft: 12 }), "Expires in 12 days");
    assert.equal(expiryPhrase({ kind: "valid", daysLeft: 400 }), null);
  });

  it("lists expired first, then soonest, and skips revoked or far-off credentials", () => {
    const alerts = credentialExpiryAlerts(
      [
        cert("soon", "2027-01-01"),
        cert("far", "2028-01-01"),
        cert("old", "2026-01-01"),
        cert("recent", "2026-12-01"),
        cert("revoked", "2026-01-01", "revoked"),
        cert("sooner", "2026-12-20"),
      ],
      NOW,
    );
    assert.deepEqual(
      alerts.map((a) => a.credential.id),
      ["old", "recent", "sooner", "soon"],
    );
  });
});

describe("verification tracks", () => {
  it("reflects only real states", () => {
    const tracks = verificationTracks({
      identityVerified: false,
      employmentVerified: false,
      documentCount: 2,
      experiences: [{ source: "self_declared" }, { source: "organisation_verified" }],
      certifications: [{ verificationState: "pending" }, { verificationState: "expired" }],
      skills: [{ verificationLevel: "self_declared" }],
    });
    const byId = Object.fromEntries(tracks.map((t) => [t.id, t]));
    // Vault files alone never start the identity track.
    assert.equal(byId.identity.status, "not_started");
    assert.deepEqual(byId.identity.steps.map((s) => s.state), ["done", "current"]);
    // A role an organisation confirmed is counted on its own; the employment check is still open.
    assert.equal(byId.employment.status, "started");
    assert.equal(byId.employment.steps[0].detail, "2 roles · 1 confirmed by an organisation");
    assert.equal(byId.credentials.status, "in_review");
    assert.deepEqual(byId.credentials.steps.map((s) => s.state), ["done", "done", "current"]);
    assert.equal(byId.credentials.note, "1 credential expired or revoked");
    assert.equal(byId.skills.status, "started");
  });

  it("does not count a peer endorsement as a verification check", () => {
    const base = { identityVerified: false, employmentVerified: false, documentCount: 0, experiences: [], certifications: [] };
    const endorsed = verificationTracks({
      ...base,
      skills: [{ verificationLevel: "community_endorsed" }, { verificationLevel: "self_declared" }],
    }).find((t) => t.id === "skills")!;
    assert.equal(endorsed.status, "started");
    assert.deepEqual(endorsed.steps.map((s) => s.state), ["done", "current"]);
    assert.equal(endorsed.steps[1].detail, "1 endorsed, 0 verified");
    for (const level of ["employer_verified", "certification_verified", "tatva_verified"] as const) {
      const verified = verificationTracks({ ...base, skills: [{ verificationLevel: level }] }).find((t) => t.id === "skills")!;
      assert.equal(verified.status, "verified");
      assert.equal(verified.steps[1].detail, "0 endorsed, 1 verified");
    }
  });

  it("explains an empty vault when identity is already verified", () => {
    const identity = verificationTracks({
      identityVerified: true,
      employmentVerified: false,
      documentCount: 0,
      experiences: [],
      certifications: [],
      skills: [],
    })[0];
    assert.equal(identity.status, "verified");
    assert.equal(identity.steps[0].detail, "Not needed. Identity is already verified");
    assert.equal(identity.fix, null);
  });

  it("starts empty passports at the first step with a fix link", () => {
    const tracks = verificationTracks({
      identityVerified: false,
      employmentVerified: false,
      documentCount: 0,
      experiences: [],
      certifications: [],
      skills: [],
    });
    for (const track of tracks) {
      assert.equal(track.status, "not_started");
      assert.equal(track.steps[0].state, "current");
      assert.ok(track.fix);
    }
    // Each fix opens the window that adds the missing thing.
    const fixes = Object.fromEntries(tracks.map((t) => [t.id, t.fix?.href]));
    assert.equal(fixes.employment, "/passport?section=employment&edit=experience");
    assert.equal(fixes.credentials, "/passport?section=credentials&edit=certification");
    assert.equal(fixes.skills, "/passport?section=skills&edit=skill");
  });
});

describe("employment track (operator check)", () => {
  const base = {
    identityVerified: false,
    documentCount: 0,
    certifications: [],
    skills: [],
  };
  const employment = (input: { employmentVerified: boolean; experiences: { source: "self_declared" | "organisation_verified" }[]; pendingChecks?: string[] }) =>
    verificationTracks({ ...base, ...input }).find((t) => t.id === "employment")!;

  it("never says an organisation confirmed anyone when only the operator flag is set", () => {
    const track = employment({ employmentVerified: true, experiences: [] });
    assert.equal(track.status, "verified");
    assert.equal(track.steps[1].label, "Employment check by Tatva");
    assert.equal(track.steps[1].detail, "Complete. It does not name an organisation");
    // No roles means the roles step is not ticked, whatever the flag says.
    assert.deepEqual(
      track.steps.map((s) => [s.state, s.detail]),
      [
        ["current", "No roles yet"],
        ["done", "Complete. It does not name an organisation"],
      ],
    );
    assert.equal(track.fix?.label, "Add a role");
    for (const step of track.steps) assert.ok(!/organisation confirm|employer/i.test(step.label), step.label);
  });

  it("offers a check request instead of waiting for an employer screen that does not exist", () => {
    const track = employment({ employmentVerified: false, experiences: [{ source: "self_declared" }] });
    assert.equal(track.status, "started");
    assert.equal(track.steps[1].detail, "No check recorded yet");
    assert.deepEqual(track.fix, { label: "Request a check", href: "/passport?section=identity&edit=verification" });
  });

  it("says a requested check is in review and stops asking for another", () => {
    const track = employment({ employmentVerified: false, experiences: [{ source: "self_declared" }], pendingChecks: ["employment"] });
    assert.equal(track.status, "in_review");
    assert.equal(track.steps[1].detail, "Requested · waiting for review");
    assert.equal(track.fix, null);
  });

  it("marks an identity request in review too", () => {
    const identity = verificationTracks({
      ...base,
      employmentVerified: false,
      experiences: [],
      pendingChecks: ["identity"],
    })[0];
    assert.equal(identity.status, "in_review");
    assert.equal(identity.steps[1].detail, "Requested · waiting for review");
  });
});

describe("me sections", () => {
  it("resolves the overview, the workspace sections and checks", () => {
    assert.equal(resolveMeSection(undefined), "identity");
    assert.equal(resolveMeSection("overview"), "identity");
    assert.equal(resolveMeSection("skills"), "skills");
    assert.equal(resolveMeSection("experience"), "employment");
    assert.equal(resolveMeSection("checks"), "checks");
    assert.equal(resolveMeSection("verification"), "checks");
    assert.equal(resolveMeSection("nonsense"), "identity");
  });

  const counts: SectionCounts = {
    roles: { total: 2, employerConfirmed: 1 },
    skills: { total: 3, verified: 1 },
    evidence: { photos: 4, siteSkills: 2, items: 1, verified: 0 },
    projects: { total: 0, verified: 0 },
    credentials: { total: 2, expired: 1, expiring: 1, verified: 1 },
    references: 1,
    education: 0,
    services: null,
    availability: "open_to_jobs",
    checks: { complete: 2, total: 4, inReview: 1 },
    documents: 2,
  };

  it("summarises each section from real counts", () => {
    const byId = Object.fromEntries(passportSectionSummaries(counts).map((s) => [s.id, s]));
    assert.deepEqual(
      [byId.employment.count, byId.employment.state],
      ["2 roles", { text: "1 employer confirmed", tone: "verified" }],
    );
    assert.deepEqual([byId.skills.count, byId.skills.state?.text], ["3 skills", "1 verified"]);
    assert.deepEqual([byId.evidence.count, byId.evidence.state], ["4 photos · 2 site skills", { text: "Claimed", tone: "neutral" }]);
    // Expired outranks verified: it is the one that needs the member.
    assert.deepEqual(byId.credentials.state, { text: "1 expired", tone: "warning" });
    assert.equal(byId.references.count, "1 reference");
    assert.equal(byId.availability.count, "Open to jobs");
    assert.deepEqual([byId.checks.count, byId.checks.state?.text], ["2 of 4 complete", "1 in review"]);
    assert.equal(byId.documents.count, "2 private files");
    assert.equal(byId.documents.href, "/passport/documents");
    assert.equal(byId.skills.href, "/passport?section=skills");
  });

  it("invites an add on empty sections and opens the add window", () => {
    const byId = Object.fromEntries(passportSectionSummaries(counts).map((s) => [s.id, s]));
    assert.equal(byId.projects.empty, true);
    assert.equal(byId.projects.count, null);
    assert.equal(byId.projects.add, "Add a project");
    assert.equal(byId.projects.href, "/passport?section=projects&edit=project");
    assert.equal(byId.education.href, "/passport?section=education&edit=education");
  });

  it("never turns a failed read into an empty section or a zero", () => {
    const summaries = passportSectionSummaries({ ...counts, roles: null, documents: null });
    const byId = Object.fromEntries(summaries.map((s) => [s.id, s]));
    assert.equal(byId.services.unavailable, true);
    assert.equal(byId.services.empty, false);
    assert.equal(byId.services.count, null);
    assert.equal(byId.services.href, "/passport?section=services");
    assert.equal(byId.employment.unavailable, true);
    // An unread vault count says nothing about how many files there are.
    assert.equal(byId.documents.count, "Private files");
    assert.equal(byId.documents.empty, false);
  });

  it("lists every section once, in switcher order", () => {
    assert.deepEqual(
      passportSectionSummaries(counts).map((s) => s.id),
      [...PASSPORT_ME_SECTIONS],
    );
  });

  it("counts expired and soon-to-expire credentials, leaving revoked ones out", () => {
    assert.deepEqual(
      credentialAlertCounts([cert("a", "2026-12-01"), cert("b", "2027-01-01"), cert("c", "2026-01-01", "revoked"), cert("d", null)], NOW),
      { expired: 1, expiring: 1 },
    );
  });
});

describe("vault helpers", () => {
  it("formats sizes and kinds", () => {
    assert.equal(formatBytes(0), "0 B");
    assert.equal(formatBytes(512), "512 B");
    assert.equal(formatBytes(2048), "2.0 KB");
    assert.equal(formatBytes(3.5 * 1024 * 1024), "3.5 MB");
    assert.equal(vaultFileKind("application/pdf"), "pdf");
    assert.equal(vaultFileKind("image/png"), "image");
    assert.equal(vaultFileKind("text/plain"), "other");
  });

  it("suggests a readable label from a file name", () => {
    assert.equal(labelFromFilename("trade_cert-2024.pdf"), "Trade cert 2024");
    assert.equal(labelFromFilename(".pdf"), "");
  });

  it("searches every term and sorts", () => {
    const docs = [
      { id: "a", label: "Aadhaar card", createdAt: "2026-01-01T00:00:00Z" },
      { id: "b", label: "Trade certificate 2024", createdAt: "2026-06-01T00:00:00Z" },
      { id: "c", label: "trade licence", createdAt: "2026-03-01T00:00:00Z" },
    ];
    assert.deepEqual(filterSortDocuments(docs, "", "newest").map((d) => d.id), ["b", "c", "a"]);
    assert.deepEqual(filterSortDocuments(docs, "", "oldest").map((d) => d.id), ["a", "c", "b"]);
    assert.deepEqual(filterSortDocuments(docs, "", "name").map((d) => d.id), ["a", "b", "c"]);
    assert.deepEqual(filterSortDocuments(docs, "TRADE", "name").map((d) => d.id), ["b", "c"]);
    assert.deepEqual(filterSortDocuments(docs, "trade 2024", "name").map((d) => d.id), ["b"]);
  });
});

describe("share and requests", () => {
  it("encodes share intents", () => {
    const intents = passportShareIntents("https://x.test/passport/a b", "Asha");
    assert.ok(intents.whatsapp.startsWith("https://wa.me/?text="));
    assert.ok(intents.linkedin.includes(encodeURIComponent("https://x.test/passport/a b")));
    assert.ok(intents.email.startsWith("mailto:?subject="));
  });

  it("detects recent timestamps", () => {
    assert.equal(isWithinDays("2026-12-10T00:00:00Z", 7, NOW), true);
    assert.equal(isWithinDays("2026-11-01T00:00:00Z", 7, NOW), false);
    assert.equal(isWithinDays("garbage", 7, NOW), false);
  });
});
