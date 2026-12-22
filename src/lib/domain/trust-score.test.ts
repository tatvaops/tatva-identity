import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { trustEvidenceChecks } from "./trust-score";

const none = { gstVerified: false, kycVerified: false, verifiedProjects: 0, verifiedReviews: 0, hasQcNotes: false };

describe("trust evidence checks", () => {
  it("stays insufficient without reviews or verified projects", () => {
    const checks = trustEvidenceChecks({ ...none, gstVerified: true, kycVerified: true });
    assert.equal(checks.insufficient, true);
    assert.equal("score" in checks, false);
  });

  it("is sufficient with a verified project or enough reviews", () => {
    assert.equal(trustEvidenceChecks({ ...none, verifiedProjects: 1 }).insufficient, false);
    assert.equal(trustEvidenceChecks({ ...none, verifiedReviews: 2 }).insufficient, false);
    assert.equal(trustEvidenceChecks({ ...none, verifiedReviews: 1 }).insufficient, true);
  });

  it("reports GST and KYC as separate checks", () => {
    const rows = trustEvidenceChecks({ ...none, gstVerified: true }).breakdown;
    assert.deepEqual(rows.slice(0, 2), [
      { label: "GST verified", ok: true },
      { label: "KYC verified", ok: false },
    ]);
  });

  it("names a check plainly when its count is zero", () => {
    const labels = trustEvidenceChecks(none).breakdown.map((row) => row.label);
    assert.deepEqual(labels, ["GST verified", "KYC verified", "Project calls checked", "QC records available", "Verified reviews"]);
  });

  it("shows counts above zero, with the number still needed when short", () => {
    const full = trustEvidenceChecks({ ...none, verifiedProjects: 2, verifiedReviews: 18, hasQcNotes: true }).breakdown;
    assert.deepEqual(full.slice(2), [
      { label: "2 project calls checked", ok: true },
      { label: "QC records available", ok: true },
      { label: "18 verified reviews", ok: true },
    ]);
    const short = trustEvidenceChecks({ ...none, verifiedProjects: 1, verifiedReviews: 1 }).breakdown;
    assert.deepEqual(short[2], { label: "1 project call checked", ok: true });
    assert.deepEqual(short[4], { label: "1 verified review, 2 needed", ok: false });
  });
});
