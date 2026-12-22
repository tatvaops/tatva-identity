import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  credentialValidity,
  credentialValidityDetail,
  credentialValidityLabel,
  expiryDateKey,
  formatCheckedAt,
  formatDateKey,
  istDateKey,
} from "./credential-status";

// 14 Dec 2026, 10:00 IST.
const NOON_IST = new Date("2026-12-14T04:30:00Z");

describe("gate credential status", () => {
  it("reads today's date in India, not UTC", () => {
    // 19:00 UTC on the 13th is already 00:30 on the 14th in India.
    assert.equal(istDateKey(new Date("2026-12-13T19:00:00Z")), "2026-12-14");
    assert.equal(istDateKey(new Date("2026-12-13T18:29:00Z")), "2026-12-13");
  });

  it("reports no expiry when none is recorded or it cannot be read", () => {
    assert.deepEqual(credentialValidity(null, NOON_IST), { kind: "no_expiry" });
    assert.deepEqual(credentialValidity("", NOON_IST), { kind: "no_expiry" });
    assert.deepEqual(credentialValidity("soon", NOON_IST), { kind: "no_expiry" });
    assert.deepEqual(credentialValidity("2026-02-31", NOON_IST), { kind: "no_expiry" });
    assert.equal(credentialValidityLabel({ kind: "no_expiry" }), "No expiry recorded");
  });

  it("is valid through the whole expiry day and expired the day after", () => {
    const today = credentialValidity("2026-12-14", NOON_IST);
    assert.deepEqual(today, { kind: "expiring", expiresOn: "2026-12-14", daysLeft: 0 });
    assert.equal(credentialValidityLabel(today), "Expires today");

    const yesterday = credentialValidity("2026-12-13", NOON_IST);
    assert.deepEqual(yesterday, { kind: "expired", expiresOn: "2026-12-13", daysAgo: 1 });
    assert.equal(credentialValidityLabel(yesterday), "Expired");
    assert.equal(credentialValidityDetail(yesterday), "Expired on 13 Dec 2026");
  });

  it("uses the India date around midnight", () => {
    // 00:30 IST on 15 Dec (still 14 Dec in UTC): a 14 Dec expiry has passed.
    const lateNight = new Date("2026-12-14T19:00:00Z");
    assert.equal(credentialValidity("2026-12-14", lateNight).kind, "expired");
    // 23:59 IST on 14 Dec: still valid.
    assert.equal(credentialValidity("2026-12-14", new Date("2026-12-14T18:29:00Z")).kind, "expiring");
  });

  it("counts days to expiry and switches to Valid beyond the window", () => {
    assert.equal(credentialValidityLabel(credentialValidity("2026-12-15", NOON_IST)), "Expires in 1 day");
    assert.equal(credentialValidityLabel(credentialValidity("2027-01-13", NOON_IST)), "Expires in 30 days");
    assert.equal(credentialValidityLabel(credentialValidity("2027-02-12", NOON_IST)), "Expires in 60 days");
    const later = credentialValidity("2027-02-13", NOON_IST);
    assert.deepEqual(later, { kind: "valid", expiresOn: "2027-02-13", daysLeft: 61 });
    assert.equal(credentialValidityLabel(later), "Valid");
    assert.equal(credentialValidityDetail(later), "Valid until 13 Feb 2027");
  });

  it("reads a timestamp expiry as its date in India", () => {
    assert.equal(expiryDateKey("2026-12-14T20:00:00Z"), "2026-12-15");
    assert.equal(expiryDateKey(" 2026-12-14 "), "2026-12-14");
  });

  it("formats dates and the checked-at time", () => {
    assert.equal(formatDateKey("2027-03-05"), "5 Mar 2027");
    assert.equal(formatCheckedAt(NOON_IST), "14 Dec 2026, 10:00 IST");
    assert.equal(formatCheckedAt(new Date("2026-12-14T19:05:00Z")), "15 Dec 2026, 00:35 IST");
  });
});
