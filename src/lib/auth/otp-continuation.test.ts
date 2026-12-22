import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import {
  acceptedCodeMatches,
  consumeContinuationToken,
  issueContinuationToken,
  recallAcceptedLogin,
  rememberAcceptedLogin,
  signAcceptedCode,
} from "./otp-continuation";

before(() => {
  delete process.env.REDIS_URL;
  process.env.OTP_HMAC_SECRET = "unit-test-secret";
  process.env.TATVA_TOKEN_ENCRYPTION_KEY = "b".repeat(64);
});

const profile = {
  token: "access-token-value-long",
  refreshToken: "refresh-token-value-long",
  userId: "pm-1",
  email: null,
  displayName: "Asha",
  avatarUrl: null,
  phone: "9876543210",
};

describe("otp continuation", () => {
  it("accepts the signed code cookie only for that phone and code", () => {
    const cookie = signAcceptedCode("9876543210", "123456");
    assert.ok(cookie);
    assert.equal(acceptedCodeMatches(cookie, "9876543210", "123456"), true);
    assert.equal(acceptedCodeMatches(cookie, "9876543210", "000000"), false);
    assert.equal(acceptedCodeMatches(cookie, "9876543211", "123456"), false);
  });

  it("lets a repeat verify reuse the accepted login for the same code", async () => {
    await rememberAcceptedLogin("9876543210", "123456", profile);
    assert.equal((await recallAcceptedLogin("9876543210", "123456"))?.userId, "pm-1");
    assert.equal(await recallAcceptedLogin("9876543210", "654321"), null);
  });

  it("consumes a continuation token once", async () => {
    const token = await issueContinuationToken("9876543210", profile);
    assert.ok(token);
    assert.equal((await consumeContinuationToken(token, "9876543210"))?.userId, "pm-1");
    assert.equal(await consumeContinuationToken(token, "9876543210"), null);
  });
});
