import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { consumeLocalOtp, issueLocalOtp, LOCAL_OTP_MAX_ATTEMPTS, localOtpSecret, mayRevealDevOtp } from "./local-otp";

before(() => {
  // Exercise the in-memory store; never reach a real Redis from unit tests.
  delete process.env.REDIS_URL;
  process.env.OTP_HMAC_SECRET = "unit-test-secret";
});

function wrongCode(otp: string) {
  return otp === "123456" ? "654321" : "123456";
}

describe("consumeLocalOtp", () => {
  it("accepts the issued code exactly once", async () => {
    const otp = await issueLocalOtp("9000000001");
    assert.deepEqual(await consumeLocalOtp("9000000001", otp), { ok: true });
    const again = await consumeLocalOtp("9000000001", otp);
    assert.equal(again.ok, false);
  });

  it("lets only one of several parallel correct submissions win", async () => {
    const otp = await issueLocalOtp("9000000002");
    const results = await Promise.all([
      consumeLocalOtp("9000000002", otp),
      consumeLocalOtp("9000000002", otp),
      consumeLocalOtp("9000000002", otp),
    ]);
    assert.equal(results.filter((result) => result.ok).length, 1);
  });

  it("burns the code after the attempt budget, even for the right code", async () => {
    const otp = await issueLocalOtp("9000000003");
    for (let i = 0; i < LOCAL_OTP_MAX_ATTEMPTS; i += 1) {
      const result = await consumeLocalOtp("9000000003", wrongCode(otp));
      assert.equal(result.ok, false);
    }
    const late = await consumeLocalOtp("9000000003", otp);
    assert.deepEqual(late, { ok: false, error: "Too many wrong codes. Request a new one." });
  });

  it("counts parallel wrong guesses against the same budget", async () => {
    const otp = await issueLocalOtp("9000000004");
    await Promise.all(
      Array.from({ length: LOCAL_OTP_MAX_ATTEMPTS + 2 }, () => consumeLocalOtp("9000000004", wrongCode(otp))),
    );
    assert.equal((await consumeLocalOtp("9000000004", otp)).ok, false);
  });

  it("resets the attempt budget when a new code is issued", async () => {
    const first = await issueLocalOtp("9000000005");
    await consumeLocalOtp("9000000005", wrongCode(first));
    await consumeLocalOtp("9000000005", wrongCode(first));
    const second = await issueLocalOtp("9000000005");
    assert.deepEqual(await consumeLocalOtp("9000000005", second), { ok: true });
  });

  it("rejects a code for another number", async () => {
    const otp = await issueLocalOtp("9000000006");
    assert.equal((await consumeLocalOtp("9000000007", otp)).ok, false);
  });
});

describe("localOtpSecret", () => {
  it("uses OTP_HMAC_SECRET when set", () => {
    assert.equal(localOtpSecret({ OTP_HMAC_SECRET: " s3cret ", NODE_ENV: "production" }), "s3cret");
  });

  it("never falls back to the service-role key in production", () => {
    assert.throws(
      () => localOtpSecret({ NODE_ENV: "production", SUPABASE_SERVICE_ROLE_KEY: "service-role" }),
      /OTP_HMAC_SECRET is required/,
    );
  });

  it("uses a fixed development secret outside production", () => {
    const secret = localOtpSecret({ NODE_ENV: "development", SUPABASE_SERVICE_ROLE_KEY: "service-role" });
    assert.notEqual(secret, "service-role");
    assert.equal(secret, localOtpSecret({ NODE_ENV: "test" }));
  });
});

describe("mayRevealDevOtp", () => {
  it("allows loopback hosts outside production", () => {
    assert.equal(mayRevealDevOtp("localhost:3000", "development"), true);
    assert.equal(mayRevealDevOtp("127.0.0.1:3000", "development"), true);
    assert.equal(mayRevealDevOtp("LOCALHOST", undefined), true);
    assert.equal(mayRevealDevOtp("[::1]:3000", "development"), true);
  });

  it("refuses production and any non-loopback host", () => {
    assert.equal(mayRevealDevOtp("localhost:3000", "production"), false);
    assert.equal(mayRevealDevOtp("preview.example.vercel.app", "development"), false);
    assert.equal(mayRevealDevOtp("localhost.evil.test", "development"), false);
    assert.equal(mayRevealDevOtp("192.168.1.20:3000", "development"), false);
    assert.equal(mayRevealDevOtp(null, "development"), false);
  });
});
