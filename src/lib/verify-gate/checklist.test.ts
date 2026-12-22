import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildGateChecklist,
  credentialCheck,
  employerBasisLabel,
  pickCurrentEmployer,
  summariseGateChecks,
} from "./checklist";

const NOW = new Date("2026-12-14T04:30:00Z");
const cred = (over: Partial<Parameters<typeof credentialCheck>[0]> = {}) => ({
  id: "c1",
  name: "Scaffolding inspector",
  issuer: "NSDC",
  expiryDate: "2027-12-01" as string | null,
  verificationState: "verified",
  ...over,
});

describe("gate checklist", () => {
  it("always lists identity and employment, from the public flags only", () => {
    const checks = buildGateChecklist({ identityVerified: true, employmentVerified: false, credentials: [], now: NOW });
    assert.deepEqual(
      checks.map((c) => [c.id, c.status, c.verified, c.tone]),
      [
        ["identity", "Verified", true, "ok"],
        ["employment", "Not verified", false, "neutral"],
      ],
    );
  });

  it("states the employment mark without naming an organisation or currency", () => {
    const [, employment] = buildGateChecklist({ identityVerified: false, employmentVerified: true, credentials: [], now: NOW });
    assert.equal(employment?.status, "Employment verified");
    assert.match(employment?.detail ?? "", /does not name an employer or confirm current employment/);
    assert.doesNotMatch(`${employment?.status} ${employment?.detail}`, /organisation/i);
  });

  it("counts a verified, in-date credential", () => {
    const check = credentialCheck(cred(), NOW);
    assert.equal(check.status, "Valid");
    assert.equal(check.verified, true);
    assert.equal(check.tone, "ok");
    assert.equal(check.detail, "Verified on IDENTITI · Valid until 1 Dec 2027 · Issued by NSDC");
  });

  it("flags a verified credential that expires soon but still counts it", () => {
    const check = credentialCheck(cred({ expiryDate: "2026-12-26" }), NOW);
    assert.equal(check.status, "Expires in 12 days");
    assert.equal(check.verified, true);
    assert.equal(check.tone, "warn");
  });

  it("shows a verified credential without an expiry date as such", () => {
    const check = credentialCheck(cred({ expiryDate: null, issuer: null }), NOW);
    assert.equal(check.status, "No expiry recorded");
    assert.equal(check.verified, true);
    assert.equal(check.detail, "Verified on IDENTITI");
  });

  it("never counts expired or revoked credentials", () => {
    const expired = credentialCheck(cred({ expiryDate: "2026-12-13" }), NOW);
    assert.deepEqual([expired.status, expired.verified, expired.tone], ["Expired", false, "fail"]);
    const marked = credentialCheck(cred({ expiryDate: null, verificationState: "expired" }), NOW);
    assert.deepEqual([marked.status, marked.verified, marked.tone], ["Expired", false, "fail"]);
    const revoked = credentialCheck(cred({ verificationState: "revoked" }), NOW);
    assert.deepEqual([revoked.status, revoked.verified, revoked.tone], ["Revoked", false, "fail"]);
  });

  it("does not present a self-declared or pending credential as verified", () => {
    const self = credentialCheck(cred({ verificationState: "self_declared" }), NOW);
    assert.deepEqual([self.status, self.verified, self.tone], ["Self declared, not verified", false, "neutral"]);
    assert.equal(self.detail, "Expiry date 1 Dec 2027 (self declared) · Issued by NSDC");
    const notSubmitted = credentialCheck(cred({ verificationState: "not_submitted" }), NOW);
    assert.equal(notSubmitted.detail, "Expiry date 1 Dec 2027 (self declared) · Issued by NSDC");
    const pending = credentialCheck(cred({ verificationState: "pending", expiryDate: "2026-12-20" }), NOW);
    assert.equal(pending.status, "Verification pending");
    assert.equal(pending.detail, "Expires in 6 days · Expiry date 20 Dec 2026 (self declared) · Issued by NSDC");
    const pendingValid = credentialCheck(cred({ verificationState: "pending" }), NOW);
    assert.equal(pendingValid.detail, "Expiry date 1 Dec 2027 (self declared) · Issued by NSDC");
    // "Valid until" is only ever said of a verified credential.
    for (const state of ["self_declared", "not_submitted", "pending", "anything_else"]) {
      assert.doesNotMatch(credentialCheck(cred({ verificationState: state }), NOW).detail ?? "", /valid/i, state);
    }
    assert.match(credentialCheck(cred(), NOW).detail ?? "", /Valid until 1 Dec 2027/);
    const none = credentialCheck(cred({ verificationState: "self_declared", expiryDate: null, issuer: " " }), NOW);
    assert.equal(none.detail, "No expiry recorded");
  });

  it("summarises as a plain count, never a score", () => {
    const checks = buildGateChecklist({
      identityVerified: true,
      employmentVerified: true,
      credentials: [cred(), cred({ id: "c2", expiryDate: "2020-01-01" })],
      now: NOW,
    });
    assert.deepEqual(summariseGateChecks(checks), { verified: 3, total: 4, headline: "3 of 4 checks verified", tone: "some" });
    const none = buildGateChecklist({ identityVerified: false, employmentVerified: false, credentials: [], now: NOW });
    assert.deepEqual(summariseGateChecks(none), { verified: 0, total: 2, headline: "0 of 2 checks verified", tone: "none" });
    const all = buildGateChecklist({ identityVerified: true, employmentVerified: true, credentials: [], now: NOW });
    assert.equal(summariseGateChecks(all).tone, "all");
    assert.equal(summariseGateChecks(all.slice(0, 1)).headline, "1 of 1 check verified");
  });
});

describe("gate current employer", () => {
  const exp = (over: Partial<Parameters<typeof pickCurrentEmployer>[0][number]> = {}) => ({
    title: "Site supervisor",
    organisationId: null as string | null,
    organisationNameText: "Acme Builders" as string | null,
    isCurrent: true,
    source: "self_declared",
    ...over,
  });

  it("returns null when nothing current is listed", () => {
    assert.equal(pickCurrentEmployer([], null), null);
    assert.equal(pickCurrentEmployer([exp({ isCurrent: false })], null), null);
    assert.equal(pickCurrentEmployer([exp({ organisationNameText: " " })], null), null);
  });

  it("prefers an organisation-verified current role", () => {
    const picked = pickCurrentEmployer(
      [exp(), exp({ organisationNameText: "Verified Infra", source: "organisation_verified", title: "Foreman" })],
      null,
    );
    assert.deepEqual(picked, { name: "Verified Infra", role: "Foreman", basis: "role_verified" });
  });

  it("marks a self-declared current role as not confirmed", () => {
    assert.deepEqual(pickCurrentEmployer([exp()], null), {
      name: "Acme Builders",
      role: "Site supervisor",
      basis: "role_self_declared",
    });
  });

  it("uses the public organisation name when the role links to it", () => {
    const org = { id: "org-1", name: "Acme Builders Pvt Ltd" };
    assert.equal(pickCurrentEmployer([exp({ organisationId: "org-1" })], org)?.name, "Acme Builders Pvt Ltd");
  });

  it("claims no role and no provenance for the profile-only fallback", () => {
    const org = { id: "org-1", name: "Acme Builders Pvt Ltd" };
    assert.deepEqual(pickCurrentEmployer([], org), { name: "Acme Builders Pvt Ltd", role: null, basis: "profile" });
    assert.equal(employerBasisLabel("profile"), "Listed on the passport as current organisation");
    assert.doesNotMatch(employerBasisLabel("profile"), /self declared|verified/i);
    assert.equal(employerBasisLabel("role_self_declared"), "Role listed as self declared");
    assert.equal(employerBasisLabel("role_verified"), "Role listed as organisation verified");
  });
});
