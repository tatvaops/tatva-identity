import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEMO_CHECKS_NOTE } from "@/lib/domain/demo";
import { EVIDENCE_STATES, OPERATOR_NAME } from "@/lib/trust/content";
import {
  buildPassportSummary,
  credentialStateAt,
  experienceFact,
  firstNameOf,
  sectionLinks,
  type PassportSummaryInput,
} from "@/features/profile/passport-summary-model";

const LIVE = "5b1f0c3e-2a7d-4c1b-9e8f-0a1b2c3d4e5f";
const DEMO = "a0000000-0000-4000-8000-000000000001";
const NOW = new Date("2026-12-22T10:00:00Z");

function input(overrides: Partial<PassportSummaryInput> = {}): PassportSummaryInput {
  return {
    profileId: LIVE,
    firstName: "Ananya",
    checks: { identity: false, employment: false, trade: false },
    operatorName: OPERATOR_NAME,
    now: NOW,
    ...overrides,
  };
}

function row(summary: ReturnType<typeof buildPassportSummary>, id: string) {
  const found = summary.rows.find((entry) => entry.id === id);
  assert.ok(found, `row ${id}`);
  return found;
}

const texts = (items: readonly { text: string }[]) => items.map((entry) => entry.text);

describe("passport summary rows", () => {
  it("lists Verified, Evidence-backed and Claimed in that order, with the product's own labels", () => {
    const summary = buildPassportSummary(input());
    assert.deepEqual(
      summary.rows.map((entry) => entry.id),
      ["verified", "evidence_backed", "claimed"],
    );
    const labels = Object.fromEntries(EVIDENCE_STATES.map((state) => [state.id, state.label]));
    for (const entry of summary.rows) assert.equal(entry.label, labels[entry.id]);
  });

  it("counts checks and checked records in the Verified row and says who checked them", () => {
    const summary = buildPassportSummary(
      input({
        checks: { identity: true, employment: false, trade: true },
        credentials: [
          { verificationState: "verified", expiryDate: null },
          { verificationState: "verified", expiryDate: "2028-04-01" },
        ],
      }),
    );
    const verified = row(summary, "verified");
    assert.deepEqual(texts(verified.items), ["Identity check", "Trade check", "2 credentials"]);
    assert.equal(verified.count, 4);
    assert.equal(verified.source, `Checked by ${OPERATOR_NAME}.`);
    assert.equal(verified.empty, null);
  });

  it("names the employment check as a check, and employers, supervisors and brands only when they checked something", () => {
    const summary = buildPassportSummary(
      input({
        checks: { identity: false, employment: true },
        roles: [{ source: "organisation_verified" }, { source: "organisation_verified" }, { source: "self_declared" }],
        photos: [
          { supervisor_verified: true, brand_verified: false },
          { supervisor_verified: false, brand_verified: true },
          { supervisor_verified: false, brand_verified: false },
        ],
      }),
    );
    const verified = row(summary, "verified");
    assert.deepEqual(texts(verified.items), ["Employment check", "2 employer-confirmed roles", "2 work photos"]);
    assert.equal(verified.source, `Checked by ${OPERATOR_NAME}, employers, site supervisors and brands.`);
    assert.deepEqual(texts(row(summary, "claimed").items), ["1 role", "1 work photo"]);
  });

  it("does not credit anyone for a row of checked skills alone", () => {
    const summary = buildPassportSummary(input({ skills: [{ verificationLevel: "certification_verified" }] }));
    const verified = row(summary, "verified");
    assert.deepEqual(texts(verified.items), ["1 skill"]);
    assert.equal(verified.source, "Each skill shows who checked it.");
  });

  it("puts project records, endorsements, reviews and confirmations in Evidence-backed, never as checks", () => {
    const summary = buildPassportSummary(
      input({
        projects: [{ verified: true }, { verified: false }, { verified: false }],
        skills: [{ verificationLevel: "community_endorsed" }, { verificationLevel: "self_declared" }],
        endorsements: 3,
        reviews: 1,
        confirmations: 2,
        endorsementNoun: "reference",
      }),
    );
    const evidence = row(summary, "evidence_backed");
    assert.deepEqual(texts(evidence.items), ["2 projects", "1 endorsed skill", "3 references", "1 supervisor review", "2 work confirmations"]);
    assert.equal(evidence.count, 9);
    assert.equal(evidence.source, "Backed by named project records, people who worked with Ananya and supervisor reviews. Not a check.");
    assert.doesNotMatch(evidence.source ?? "", /verif|checked by/i);
    assert.deepEqual(texts(row(summary, "verified").items), ["1 project"]);
  });

  it("never counts a demonstration project on a live member's passport", () => {
    const demoProject = { id: "b2100000-0000-4000-8000-00000000001e", verified: false };
    const liveProject = { id: "9c4e2f1a-6b3d-4e8f-a1b2-c3d4e5f60718", verified: false };
    const live = buildPassportSummary(input({ projects: [demoProject, liveProject] }));
    assert.deepEqual(texts(row(live, "evidence_backed").items), ["1 project"]);
    const onlyDemo = buildPassportSummary(input({ projects: [demoProject] }));
    assert.equal(row(onlyDemo, "evidence_backed").empty, "None yet");
    // A demonstration record lists its own sample projects, as its other rows do.
    const demo = buildPassportSummary(input({ profileId: DEMO, projects: [demoProject] }));
    assert.deepEqual(texts(row(demo, "evidence_backed").items), ["1 project"]);
  });

  it("keeps self-declared records in Claimed and leaves expired and revoked credentials out", () => {
    const summary = buildPassportSummary(
      input({
        roles: [{ source: "self_declared" }, { source: "self_declared" }],
        skills: [{ verificationLevel: "self_declared" }],
        credentials: [
          { verificationState: "self_declared", expiryDate: null },
          { verificationState: "pending", expiryDate: null },
          { verificationState: "not_submitted", expiryDate: null },
          { verificationState: "expired", expiryDate: null },
          { verificationState: "revoked", expiryDate: null },
          // Verified, but its expiry date has passed: it no longer counts as verified.
          { verificationState: "verified", expiryDate: "2025-03-31" },
        ],
      }),
    );
    const claimed = row(summary, "claimed");
    assert.deepEqual(texts(claimed.items), ["2 roles", "1 skill", "3 credentials"]);
    assert.equal(claimed.count, 6);
    assert.equal(claimed.source, "Self declared by Ananya. Not checked yet.");
    assert.equal(row(summary, "verified").items.length, 0);
    assert.equal(row(summary, "verified").empty, "None yet");
  });

  it("says None yet for an empty row and nothing at all when the passport is empty", () => {
    const summary = buildPassportSummary(input({ roles: [], skills: [], credentials: [], projects: [], endorsements: 0 }));
    for (const entry of summary.rows) {
      assert.equal(entry.empty, "None yet");
      assert.equal(entry.count, null);
      assert.equal(entry.source, null);
    }
    assert.equal(summary.nothing, true);
    assert.deepEqual(summary.missing, []);
  });

  it("never turns a failed read into a zero", () => {
    const summary = buildPassportSummary(
      input({
        checks: { identity: true, employment: false },
        credentials: null,
        roles: [{ source: "self_declared" }],
        skills: null,
        endorsements: null,
      }),
    );
    const verified = row(summary, "verified");
    assert.deepEqual(texts(verified.items), ["Identity check"]);
    assert.equal(verified.count, null, "a total with credentials unread would be wrong");
    assert.equal(verified.partial, true);
    const evidence = row(summary, "evidence_backed");
    assert.equal(evidence.items.length, 0);
    assert.equal(evidence.empty, "Not known right now.");
    assert.equal(row(summary, "claimed").count, null);
    assert.deepEqual(summary.missing, ["skills", "credentials", "endorsements"]);
    assert.equal(summary.nothing, false);
  });

  it("treats a list that is not on the page as absent, not as failed", () => {
    const summary = buildPassportSummary(input({ checks: { identity: true, employment: false }, photos: undefined }));
    assert.equal(row(summary, "verified").count, 1);
    assert.deepEqual(summary.missing, []);
  });

  it("shows the demonstration note in place of checks on a demonstration record", () => {
    const summary = buildPassportSummary(
      input({
        profileId: DEMO,
        checks: { identity: true, employment: true, trade: true },
        roles: [{ source: "organisation_verified" }],
        credentials: [{ verificationState: "verified", expiryDate: null }],
        photos: [{ supervisor_verified: true, brand_verified: false }],
      }),
    );
    const verified = row(summary, "verified");
    assert.equal(verified.items.length, 0);
    assert.equal(verified.empty, DEMO_CHECKS_NOTE);
    assert.equal(summary.demo, true);
    assert.deepEqual(texts(row(summary, "claimed").items), ["1 role", "1 credential", "1 work photo"]);
  });

  it("links an item only to a section the page renders", () => {
    const summary = buildPassportSummary(
      input({
        checks: { identity: true, employment: false },
        skills: [{ verificationLevel: "tatva_verified" }, { verificationLevel: "self_declared" }],
        anchors: { skills: "#skills" },
      }),
    );
    const verified = row(summary, "verified");
    assert.equal(verified.items.find((entry) => entry.key === "identity")?.href, null);
    assert.equal(verified.items.find((entry) => entry.key === "skills")?.href, "#skills");
    assert.equal(row(summary, "claimed").items[0]?.href, "#skills");
  });

  it("uses a neutral line without a first name", () => {
    const summary = buildPassportSummary(input({ firstName: "  ", roles: [{ source: "self_declared" }], endorsements: 1 }));
    assert.equal(row(summary, "claimed").source, "Self declared. Not checked yet.");
    assert.equal(row(summary, "evidence_backed").source, "Backed by people who worked with them. Not a check.");
  });
});

describe("credential state today", () => {
  it("reads revoked, expired and passed expiry dates the way the credential list does", () => {
    assert.equal(credentialStateAt({ verificationState: "revoked", expiryDate: "2030-01-01" }, NOW), "revoked");
    assert.equal(credentialStateAt({ verificationState: "expired", expiryDate: null }, NOW), "expired");
    assert.equal(credentialStateAt({ verificationState: "verified", expiryDate: "2026-12-21" }, NOW), "expired");
    assert.equal(credentialStateAt({ verificationState: "verified", expiryDate: "2026-12" }, NOW), "verified");
    assert.equal(credentialStateAt({ verificationState: "pending", expiryDate: null }, NOW), "pending");
  });
});

describe("experience fact", () => {
  it("works out experience from dated roles, overlaps counted once", () => {
    const fact = experienceFact({
      roles: [
        { startDate: "2020-01-01", endDate: "2021-12-31", isCurrent: false },
        { startDate: "2021-06-01", endDate: null, isCurrent: true },
      ],
      statedYears: 15,
      now: NOW,
    });
    assert.deepEqual(fact, { text: "7 yrs in listed roles", basis: "roles" });
  });

  it("falls back to the stated figure, labelled as self declared", () => {
    assert.deepEqual(experienceFact({ roles: [{ startDate: null, endDate: null, isCurrent: false }], statedYears: 8, now: NOW }), {
      text: "8 yrs experience (self declared)",
      basis: "stated",
    });
    assert.deepEqual(experienceFact({ roles: null, statedYears: 1 }), { text: "1 yr experience (self declared)", basis: "stated" });
    assert.equal(experienceFact({ roles: [], statedYears: 0 }), null);
    assert.equal(experienceFact({}), null);
  });
});

describe("page helpers", () => {
  it("lists the sections that render, in order, each once", () => {
    assert.deepEqual(
      sectionLinks([
        { id: "about", label: "About", show: true },
        { id: "projects", label: "Projects", show: false },
        { id: "skills", label: "Skills", show: true },
        { id: "skills", label: "Skills again", show: true },
      ]),
      [
        { id: "about", label: "About" },
        { id: "skills", label: "Skills" },
      ],
    );
  });

  it("takes the first word of a name", () => {
    assert.equal(firstNameOf("  Ananya   Rao "), "Ananya");
    assert.equal(firstNameOf(""), null);
    assert.equal(firstNameOf(null), null);
  });
});
