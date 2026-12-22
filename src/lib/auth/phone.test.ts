import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { e164India, normalizeIndianMobile, phoneLoginEmail } from "./phone";

describe("normalizeIndianMobile", () => {
  it("accepts the common Indian writings of one mobile", () => {
    for (const raw of ["9876543210", "+91 98765 43210", "09876543210", "919876543210", "0091 98765 43210"]) {
      assert.equal(normalizeIndianMobile(raw), "9876543210", raw);
    }
  });

  it("keeps the last 10 digits when a 91 prefix is present", () => {
    assert.equal(normalizeIndianMobile("0919876543210"), "9876543210");
  });

  it("rejects numbers that are not Indian mobiles", () => {
    assert.equal(normalizeIndianMobile("5876543210"), null);
    assert.equal(normalizeIndianMobile("987654321"), null);
    assert.equal(normalizeIndianMobile("1234567890"), null);
    assert.equal(normalizeIndianMobile(""), null);
  });

  it("stores E.164 and keeps the existing login email", () => {
    assert.equal(e164India("9876543210"), "+919876543210");
    assert.equal(phoneLoginEmail("9876543210"), "phone_919876543210@tatvaops.local");
  });
});
