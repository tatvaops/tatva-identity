import assert from "node:assert/strict";
import { test } from "node:test";
import {
  anySectionFailed,
  expiryText,
  ledgerSummaryLine,
  loadFailed,
  sectionFailures,
  standardCategoryId,
  verificationLedger,
} from "@/features/company/company-record";
import type { OrgCredential } from "@/lib/types/identity";

const ok = { meta: { configured: true, error: null } };
const failed = { meta: { configured: true, error: "unavailable" } };
const unconfigured = { meta: { configured: false, error: null } };

function credential(partial: Partial<OrgCredential> & Pick<OrgCredential, "id" | "category">): OrgCredential {
  return { name: "", verificationState: "verified", expiryLabel: null, ...partial };
}

test("a failed or unconfigured read counts as failed, a clean read does not", () => {
  assert.equal(loadFailed(ok.meta), false);
  assert.equal(loadFailed(failed.meta), true);
  assert.equal(loadFailed(unconfigured.meta), true);
});

test("sectionFailures keeps only the sections whose read failed", () => {
  const failures = sectionFailures({ people: ok, projects: failed, jobs: unconfigured, gigs: ok });
  assert.deepEqual(failures, { projects: true, jobs: true });
  assert.equal(anySectionFailed(failures, ["people", "gigs"]), false);
  assert.equal(anySectionFailed(failures, ["people", "projects"]), true);
  assert.equal(anySectionFailed(undefined, ["projects"]), false);
});

test("an empty ledger lists every standard check as not submitted", () => {
  const ledger = verificationLedger([]);
  assert.equal(ledger.onRecord.length, 0);
  assert.equal(ledger.notSubmitted.length, ledger.standardTotal);
  assert.equal(ledgerSummaryLine(ledger), "No business checks on record yet");
});

test("submitted checks lead in ledger order and lapsed ones are never dropped", () => {
  const ledger = verificationLedger([
    credential({ id: "c2", category: "PAN", name: "PAN", verificationState: "expired", expiryLabel: "Expired Mar 2026" }),
    credential({ id: "c1", category: " gst ", name: "GST registration" }),
    credential({ id: "c3", category: "Office Address", verificationState: "pending" }),
    credential({ id: "c4", category: "bank", verificationState: "revoked" }),
  ]);
  assert.deepEqual(
    ledger.onRecord.map((row) => [row.key, row.state]),
    [
      ["c1", "verified"],
      ["c2", "expired"],
      ["c3", "pending"],
      ["c4", "revoked"],
    ],
  );
  assert.equal(ledger.onRecord[2].label, "Office address");
  assert.equal(ledger.onRecord[1].expiryLabel, "Expired Mar 2026");
  assert.equal(ledger.standardOnRecord, 4);
  assert.equal(ledger.notSubmitted.length, ledger.standardTotal - 4);
  assert.equal(ledger.notSubmitted.some((row) => row.id === "gst"), false);
  assert.equal(ledgerSummaryLine(ledger), `4 of ${ledger.standardTotal} standard checks on record · 1 verified · 2 lapsed`);
});

test("credentials outside the standard list stay on record without inflating the standard count", () => {
  const ledger = verificationLedger([
    credential({ id: "x1", category: "safety", name: "Contractor safety rating" }),
    credential({ id: "x2", category: "gst", verificationState: "not_submitted" }),
  ]);
  assert.equal(ledger.standardOnRecord, 0);
  assert.equal(ledger.otherOnRecord, 1);
  assert.deepEqual(ledger.onRecord.map((row) => row.label), ["Contractor safety rating"]);
  assert.equal(ledger.onRecord[0].standard, false);
  assert.equal(ledger.notSubmitted.some((row) => row.id === "gst"), true);
  assert.equal(ledgerSummaryLine(ledger), "1 credential on record · 1 verified · 1 listed, not yet submitted");
  const mixed = verificationLedger([
    credential({ id: "x1", category: "safety", name: "Contractor safety rating" }),
    credential({ id: "g", category: "gst" }),
  ]);
  assert.equal(
    ledgerSummaryLine(mixed),
    `1 of ${mixed.standardTotal} standard checks on record · 1 other credential · 2 verified`,
  );
});

test("two records in one standard check are both shown and counted once", () => {
  const ledger = verificationLedger([
    credential({ id: "a", category: "insurance", name: "Policy 2025", verificationState: "expired" }),
    credential({ id: "b", category: "insurance", name: "Policy 2026" }),
  ]);
  assert.equal(ledger.standardOnRecord, 1);
  assert.equal(ledger.onRecord.length, 2);
  assert.equal(ledger.lapsed, 1);
});

test("a record the organisation listed but did not submit is named, never counted as on record", () => {
  const ledger = verificationLedger([
    credential({ id: "g", category: "GST", name: "GST", verificationState: "not_submitted" }),
    credential({ id: "i", category: "quality", name: "ISO 9001", verificationState: "not_submitted" }),
  ]);
  assert.equal(ledger.onRecord.length, 0);
  assert.equal(ledger.standardOnRecord, 0);
  assert.equal(ledger.verified, 0);
  assert.equal(ledger.listed, 2);
  assert.deepEqual(ledger.notSubmitted.find((row) => row.id === "gst")?.listedAs, ["GST"]);
  assert.deepEqual(ledger.notSubmitted.find((row) => row.id === "pan")?.listedAs, []);
  assert.deepEqual(ledger.listedOther, [{ key: "i", label: "ISO 9001" }]);
  assert.equal(ledgerSummaryLine(ledger), "No business checks on record yet · 2 listed, not yet submitted");

  // A submitted record in the same check takes the check out of "not submitted".
  const both = verificationLedger([
    credential({ id: "g1", category: "gst", name: "GST (old)", verificationState: "not_submitted" }),
    credential({ id: "g2", category: "gst", name: "GST" }),
  ]);
  assert.equal(both.notSubmitted.some((row) => row.id === "gst"), false);
  assert.deepEqual(both.onRecord.map((row) => row.key), ["g2"]);
  assert.equal(ledgerSummaryLine(both), `1 of ${both.standardTotal} standard checks on record · 1 verified · 1 listed, not yet submitted`);
});

test("free-text categories match a standard check by id, label or alias", () => {
  assert.equal(standardCategoryId(" gst "), "gst");
  assert.equal(standardCategoryId("GST registration"), "gst");
  assert.equal(standardCategoryId("Business registration"), "registration");
  assert.equal(standardCategoryId("Trade license"), "trade_licence");
  assert.equal(standardCategoryId("trade-licence"), "trade_licence");
  assert.equal(standardCategoryId("Bank verification"), "bank");
  assert.equal(standardCategoryId("Professional certifications"), "professional");
  // Not guessed: vague or unrelated categories stay outside the standard list.
  assert.equal(standardCategoryId("licence"), null);
  assert.equal(standardCategoryId("safety"), null);
  assert.equal(standardCategoryId("ISO 9001"), null);
  assert.equal(standardCategoryId(""), null);

  const ledger = verificationLedger([credential({ id: "g", category: "GST registration", name: "GST certificate" })]);
  assert.equal(ledger.standardOnRecord, 1);
  assert.equal(ledger.otherOnRecord, 0);
  assert.equal(ledger.onRecord[0].standard, true);
  assert.equal(ledger.notSubmitted.some((row) => row.id === "gst"), false);
  assert.equal(ledgerSummaryLine(ledger), `1 of ${ledger.standardTotal} standard checks on record · 1 verified`);
});

test("a bare expiry date gets context; a label that already reads as a sentence is kept", () => {
  assert.equal(expiryText("2027", "verified"), "Valid to 2027");
  assert.equal(expiryText(" Mar 2027 ", "verified"), "Valid to Mar 2027");
  assert.equal(expiryText("31 March 2027", "verified"), "Valid to 31 March 2027");
  assert.equal(expiryText("03/2027", "verified"), "Valid to 03/2027");
  // Only a verified record is described as valid.
  assert.equal(expiryText("2027", "pending"), "Expiry: 2027");
  assert.equal(expiryText("2024", "expired"), "Expiry: 2024");
  assert.equal(expiryText("2024", "revoked"), "Expiry: 2024");
  assert.equal(expiryText("Expired Mar 2026", "expired"), "Expired Mar 2026");
  assert.equal(expiryText("Renewal due 2027", "verified"), "Renewal due 2027");
  assert.equal(expiryText("  ", "verified"), null);
  assert.equal(expiryText(null, "verified"), null);
});
