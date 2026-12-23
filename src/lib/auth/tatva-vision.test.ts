import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  VISION_PROFILE_PATHS,
  VISION_REFRESH_PATH,
  VISION_SEND_OTP_PATH,
  VISION_VERIFY_OTP_PATH,
  accessTokenNeedsRefresh,
  localOtpAllowed,
  parseVisionProfile,
  visionEnvStatus,
  visionExplicitUserId,
  visionVerificationAccepted,
} from "@/lib/auth/tatva-vision";
import { PRODUCTION_SUPABASE_REF, TATVA_DEV_API_ORIGIN, TATVA_PROD_API_ORIGIN } from "@/lib/tatva-ops/stack";

describe("vision routes", () => {
  it("calls the live Users API paths, not the retired /vision routes", () => {
    assert.equal(VISION_SEND_OTP_PATH, "/users/api/auth/send-otp");
    assert.equal(VISION_VERIFY_OTP_PATH, "/users/api/auth/verify-otp");
    assert.equal(VISION_REFRESH_PATH, "/users/api/auth/refresh");
    assert.equal(VISION_PROFILE_PATHS[0], "/users/api/auth/me");
    assert.equal(VISION_SEND_OTP_PATH.includes("/vision/"), false);
    assert.equal(VISION_VERIFY_OTP_PATH.includes("/vision/"), false);
  });

  it("exposes operator-safe Vision env status without secrets", () => {
    const status = visionEnvStatus({
      NODE_ENV: "development",
      TATVA_USERS_API_BASE_URL: TATVA_PROD_API_ORIGIN,
    });
    assert.equal(status.sendPath, VISION_SEND_OTP_PATH);
    assert.equal(status.verifyPath, VISION_VERIFY_OTP_PATH);
    assert.equal(status.refreshPath, VISION_REFRESH_PATH);
    assert.equal(typeof status.enabled, "boolean");
    assert.equal(status.baseUrl, TATVA_DEV_API_ORIGIN);
    assert.equal(status.stack, "dev");
    assert.equal(status.customBaseIgnored, true);
  });

  it("reports opsapi on production Identiti when not forced to dev", () => {
    const status = visionEnvStatus({
      NODE_ENV: "production",
      VERCEL_ENV: "production",
      NEXT_PUBLIC_SUPABASE_URL: `https://${PRODUCTION_SUPABASE_REF}.supabase.co`,
      NEXT_PUBLIC_APP_ORIGIN: "https://identiti.withtatva.ai",
    });
    assert.equal(status.stack, "prod");
    assert.equal(status.baseUrl, TATVA_PROD_API_ORIGIN);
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
  it("reads nested and flat shapes including refresh + user id", () => {
    const profile = parseVisionProfile({
      data: {
        token: "abc",
        refreshToken: "ref",
        user: { _id: "u1", fullName: "Asha", email: "a@example.com" },
      },
    });
    assert.equal(profile.token, "abc");
    assert.equal(profile.refreshToken, "ref");
    assert.equal(profile.userId, "u1");
    assert.equal(profile.displayName, "Asha");
    assert.equal(parseVisionProfile("not json").token, null);
  });

  it("reads jwt and a bearer header when the body has no token key", () => {
    assert.equal(parseVisionProfile({ jwt: "headerless" }).token, "headerless");
    const headers = new Headers({ authorization: "Bearer from-header" });
    assert.equal(parseVisionProfile({ success: true }, headers).token, "from-header");
  });

  it("reads a Mongo-style user id and a deeper nested user", () => {
    assert.equal(parseVisionProfile({ data: { user: { _id: { $oid: "6aad08e3674a0e84b6a26aa2" } } } }).userId, "6aad08e3674a0e84b6a26aa2");
    assert.equal(
      parseVisionProfile({ data: { data: { user: { _id: "6aad08e3674a0e84b6a26aa2" } } } }).userId,
      "6aad08e3674a0e84b6a26aa2",
    );
  });
});

describe("visionExplicitUserId", () => {
  const user = "6aad08e3674a0e84b6a26aa2";
  const other = "7bbe19f4785b1f95c7b37bb3";

  it("reads a user record at the usual nestings, Mongo-style ids included", () => {
    assert.equal(visionExplicitUserId({ user: { _id: user } }), user);
    assert.equal(visionExplicitUserId({ data: { user: { id: user } } }), user);
    assert.equal(visionExplicitUserId({ data: { data: { user: { _id: { $oid: user } } } } }), user);
  });

  it("reads a userId or user_id field", () => {
    assert.equal(visionExplicitUserId({ data: { accessToken: "a", userId: user } }), user);
    assert.equal(visionExplicitUserId({ user_id: user, token: "a" }), user);
  });

  it("ignores a bare _id or id on the answer itself, which may be a token record", () => {
    assert.equal(visionExplicitUserId({ data: { _id: other, accessToken: "a", refreshToken: "r" } }), null);
    assert.equal(visionExplicitUserId({ _id: other, id: other, token: "a" }), null);
    assert.equal(parseVisionProfile({ data: { _id: other, accessToken: "a" } }).userId, other);
  });

  it("names nobody for answers without a user", () => {
    assert.equal(visionExplicitUserId({ success: true, data: { accessToken: "a" } }), null);
    assert.equal(visionExplicitUserId("not json"), null);
    assert.equal(visionExplicitUserId(null), null);
  });
});

describe("access token refresh window", () => {
  it("refreshes inside the last 30 seconds", () => {
    const exp = Math.floor(Date.now() / 1000) + 10;
    const payload = Buffer.from(JSON.stringify({ exp })).toString("base64url");
    assert.equal(accessTokenNeedsRefresh(`aaa.${payload}.sig`), true);
  });

  it("leaves a token that still has more than 30 seconds", () => {
    const exp = Math.floor(Date.now() / 1000) + 120;
    const payload = Buffer.from(JSON.stringify({ exp })).toString("base64url");
    assert.equal(accessTokenNeedsRefresh(`aaa.${payload}.sig`), false);
  });
});

describe("localOtpAllowed", () => {
  it("never allows a fake code on a deployed runtime", () => {
    assert.equal(localOtpAllowed({ TATVA_VISION_OTP_ENABLED: "false", NODE_ENV: "production" }), false);
    assert.equal(
      localOtpAllowed({ TATVA_VISION_OTP_ENABLED: "false", NODE_ENV: "development", VERCEL_ENV: "preview" }),
      false,
    );
    assert.equal(localOtpAllowed({ TATVA_VISION_OTP_ENABLED: "false", NODE_ENV: "development" }), true);
  });
});
