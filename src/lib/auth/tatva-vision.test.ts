import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  VISION_PROFILE_PATHS,
  VISION_SEND_OTP_PATH,
  VISION_VERIFY_OTP_PATH,
  parseVisionProfile,
  visionEnvStatus,
  visionVerificationAccepted,
} from "@/lib/auth/tatva-vision";

describe("vision routes", () => {
  it("calls the live Users API paths, not the retired /vision routes", () => {
    assert.equal(VISION_SEND_OTP_PATH, "/users/api/auth/send-otp");
    assert.equal(VISION_VERIFY_OTP_PATH, "/users/api/auth/verify-otp");
    assert.equal(VISION_PROFILE_PATHS[0], "/users/api/users/me");
    assert.equal(VISION_SEND_OTP_PATH.includes("/vision/"), false);
    assert.equal(VISION_VERIFY_OTP_PATH.includes("/vision/"), false);
  });

  it("exposes operator-safe Vision env status without secrets", () => {
    const status = visionEnvStatus();
    assert.equal(status.sendPath, VISION_SEND_OTP_PATH);
    assert.equal(status.verifyPath, VISION_VERIFY_OTP_PATH);
    assert.equal(typeof status.enabled, "boolean");
    assert.ok(status.baseUrl.startsWith("http"));
  });
});

describe("visionVerificationAccepted", () => {
  it("accepts a 2xx answer that does not report failure", () => {
    assert.equal(visionVerificationAccepted(200, { success: true, data: { token: "t" } }), true);
    assert.equal(visionVerificationAccepted(200, { message: "OTP verified" }), true);
    assert.equal(visionVerificationAccepted(201, null), true);
  });

  it("rejects non-2xx statuses", () => {
    for (const status of [0, 301, 400, 401, 429, 500, 502]) {
      assert.equal(visionVerificationAccepted(status, { success: true }), false, String(status));
    }
  });

  it("rejects a 2xx answer whose body reports failure", () => {
    for (const body of [
      { success: false },
      { verified: false },
      { valid: "false" },
      { status: "FAILED" },
      { status: "expired" },
      { error: "Invalid OTP" },
      { data: { success: false } },
      { data: { error: { code: "OTP_MISMATCH" } } },
    ]) {
      assert.equal(visionVerificationAccepted(200, body), false, JSON.stringify(body));
    }
  });
});

describe("parseVisionProfile", () => {
  it("reads nested and flat shapes", () => {
    const profile = parseVisionProfile({ data: { token: "abc", user: { fullName: "Asha", email: "a@example.com" } } });
    assert.equal(profile.token, "abc");
    assert.equal(profile.displayName, "Asha");
    assert.equal(parseVisionProfile("not json").token, null);
  });
});
