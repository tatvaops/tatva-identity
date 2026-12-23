import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { before, describe, it, mock } from "node:test";
import {
  acceptedCodeMatches,
  claimAcceptedLogin,
  consumeContinuationToken,
  issueContinuationToken,
  recallAcceptedLogin,
  rememberAcceptedLogin,
  signAcceptedCode,
  startSessionOnce,
} from "./otp-continuation";

before(() => {
  delete process.env.REDIS_URL;
  process.env.OTP_HMAC_SECRET = "unit-test-secret";
  process.env.TATVA_TOKEN_ENCRYPTION_KEY = "b".repeat(64);
  // Store keys name the TatvaOps stack: pin it, so the tests that flip NODE_ENV keep the same keys.
  process.env.TATVA_STACK = "dev";
});

/** The dev-only proof key in the source, which anyone can read. */
const PUBLIC_DEV_KEY = "tatva-otp-proof-dev-only";
const PRODUCTION_WITHOUT_SECRET = { NODE_ENV: "production", OTP_HMAC_SECRET: undefined };
const DEVELOPMENT_WITHOUT_SECRET = { NODE_ENV: "development", OTP_HMAC_SECRET: undefined };

/** Runs `run` with these variables (undefined removes one), then puts the old values back. */
async function withEnv(vars: Record<string, string | undefined>, run: () => Promise<void>) {
  // Next types NODE_ENV as read-only; these tests need to flip it.
  const env = process.env as Record<string, string | undefined>;
  const saved = Object.fromEntries(Object.keys(vars).map((name) => [name, env[name]]));
  const apply = (values: Record<string, string | undefined>) => {
    for (const [name, value] of Object.entries(values)) {
      if (value === undefined) delete env[name];
      else env[name] = value;
    }
  };
  apply(vars);
  try {
    await run();
  } finally {
    apply(saved);
  }
}

/** The accepted cookie this server sets for a phone and code, as that browser sends it back. */
function cookieFor(digits: string, code: string, nowMs?: number) {
  return signAcceptedCode(digits, code, nowMs) ?? undefined;
}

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

  it("refuses the accepted login to a second device that lacks this browser's signed cookie", async () => {
    await rememberAcceptedLogin("9876543210", "123456", profile);
    // Someone else who saw the code: no cookie, a cookie for another code or number, junk, or an expired one.
    for (const cookie of [
      undefined,
      cookieFor("9876543210", "654321"),
      cookieFor("9876543211", "123456"),
      "1.junk",
      cookieFor("9876543210", "123456", Date.now() - 6 * 60 * 1000),
    ]) {
      assert.equal(await claimAcceptedLogin("9876543210", "123456", cookie), null);
    }
    assert.equal(await claimAcceptedLogin("9876543210", "654321", cookieFor("9876543210", "654321")), null);
    // Their tries use nothing up: the browser that had the code accepted still gets its retry.
    assert.equal((await claimAcceptedLogin("9876543210", "123456", cookieFor("9876543210", "123456")))?.userId, "pm-1");
  });

  it("starts one session from the remembered login, for the browser that had the code accepted", async () => {
    await rememberAcceptedLogin("9876543212", "123456", profile);
    const cookie = cookieFor("9876543212", "123456");
    const claimed = await claimAcceptedLogin("9876543212", "123456", cookie);
    assert.ok(claimed);
    assert.equal(claimed.userId, "pm-1");
    await startSessionOnce({ digits: "9876543212", profile: claimed }, "123456", async () => ({ status: 200 }));
    // The code is used: that browser's next try finds nothing, so it goes to TatvaOps, which refuses it.
    assert.equal(await claimAcceptedLogin("9876543212", "123456", cookie), null);
  });

  it("keeps the login for that browser's retry until a session starts", async () => {
    await rememberAcceptedLogin("9876543217", "123456", profile);
    const cookie = cookieFor("9876543217", "123456");
    const login = { digits: "9876543217", profile };
    // A session step that fails or refuses puts the claimed login back.
    for (const status of [500, 503, 409]) {
      assert.ok(await claimAcceptedLogin("9876543217", "123456", cookie));
      assert.equal((await startSessionOnce(login, "123456", async () => ({ status }))).status, status);
    }
    // So does one that throws, and its error still reaches the caller.
    assert.ok(await claimAcceptedLogin("9876543217", "123456", cookie));
    const crash = async (): Promise<{ status: number }> => {
      throw new Error("session step crashed");
    };
    await assert.rejects(startSessionOnce(login, "123456", crash), /session step crashed/);
    // The retry that starts a session uses it up.
    assert.ok(await claimAcceptedLogin("9876543217", "123456", cookie));
    await startSessionOnce(login, "123456", async () => ({ status: 200 }));
    assert.equal(await claimAcceptedLogin("9876543217", "123456", cookie), null);
  });

  it("forgets the login once any session starts for the phone, from a fresh code or a continuation", async () => {
    const login = { digits: "9876543218", profile };
    const cookie = cookieFor("9876543218", "123456");
    // TatvaOps accepted the code and the session started: nothing is kept for a retry.
    await startSessionOnce(login, "123456", async () => ({ status: 200 }));
    assert.equal(await recallAcceptedLogin("9876543218", "123456", cookie), null);
    // The session did not start: the login is kept for this browser's retry...
    await startSessionOnce(login, "123456", async () => ({ status: 500 }));
    assert.equal((await recallAcceptedLogin("9876543218", "123456", cookie))?.userId, "pm-1");
    // ...until the continuation token, which carries no code, starts the session.
    await startSessionOnce(login, undefined, async () => ({ status: 200 }));
    assert.equal(await recallAcceptedLogin("9876543218", "123456", cookie), null);
  });

  it("gives the remembered login to only one of the retries sent together", async () => {
    await rememberAcceptedLogin("9876543219", "123456", profile);
    const cookie = cookieFor("9876543219", "123456");
    let sessions = 0;
    const slowSession = async () => {
      // Slow enough that every retry looks the login up before the first session has started.
      await new Promise((resolve) => setTimeout(resolve, 20));
      sessions += 1;
      return { status: 200 };
    };
    const results = await Promise.all(
      Array.from({ length: 5 }, async () => {
        const claimed = await claimAcceptedLogin("9876543219", "123456", cookie);
        return claimed ? startSessionOnce({ digits: "9876543219", profile: claimed }, "123456", slowSession) : null;
      }),
    );
    assert.equal(results.filter(Boolean).length, 1);
    assert.equal(sessions, 1);
  });

  it("keeps an accepted login only for a short retry window", async () => {
    mock.timers.enable({ apis: ["Date"], now: Date.now() });
    try {
      await rememberAcceptedLogin("9876543213", "123456", profile);
      const cookie = cookieFor("9876543213", "123456");
      mock.timers.tick(30_000);
      assert.equal((await recallAcceptedLogin("9876543213", "123456", cookie))?.userId, "pm-1");
      // Past two minutes it is gone, while the cookie itself is still valid.
      mock.timers.tick(91_000);
      assert.equal(acceptedCodeMatches(cookie, "9876543213", "123456"), true);
      assert.equal(await recallAcceptedLogin("9876543213", "123456", cookie), null);
    } finally {
      mock.timers.reset();
    }
  });

  it("stores no accepted login and signs no cookie in production without OTP_HMAC_SECRET", async () => {
    await withEnv(PRODUCTION_WITHOUT_SECRET, async () => {
      assert.equal(signAcceptedCode("9876543214", "123456"), null);
      await rememberAcceptedLogin("9876543214", "123456", profile);
      // Nor after a session step that did not start, the case a remembered login is for.
      await startSessionOnce({ digits: "9876543214", profile }, "123456", async () => ({ status: 500 }));
    });
    // Nothing was stored, not even under the dev-only key: a server using that key finds nothing.
    await withEnv(DEVELOPMENT_WITHOUT_SECRET, async () => {
      assert.equal(await recallAcceptedLogin("9876543214", "123456", cookieFor("9876543214", "123456")), null);
    });
  });

  it("recalls no accepted login in production without OTP_HMAC_SECRET", async () => {
    let cookie: string | undefined;
    // A login remembered under the dev-only key, with that key's cookie, works on a development server...
    await withEnv(DEVELOPMENT_WITHOUT_SECRET, async () => {
      await rememberAcceptedLogin("9876543215", "123456", profile);
      cookie = cookieFor("9876543215", "123456");
      assert.equal((await recallAcceptedLogin("9876543215", "123456", cookie))?.userId, "pm-1");
    });
    // ...and production never honours it.
    await withEnv(PRODUCTION_WITHOUT_SECRET, async () => {
      assert.equal(acceptedCodeMatches(cookie, "9876543215", "123456"), false);
      assert.equal(await recallAcceptedLogin("9876543215", "123456", cookie), null);
      assert.equal(await claimAcceptedLogin("9876543215", "123456", cookie), null);
    });
  });

  it("never accepts a cookie made with the public dev-only key in production", async () => {
    const exp = Date.now() + 60_000;
    const forged = `${exp}.${createHmac("sha256", PUBLIC_DEV_KEY).update(`9876543216:123456:${exp}`).digest("hex")}`;
    // Anyone can make this cookie, which is why only a development server accepts it.
    await withEnv(DEVELOPMENT_WITHOUT_SECRET, async () => {
      assert.equal(acceptedCodeMatches(forged, "9876543216", "123456"), true);
    });
    await withEnv(PRODUCTION_WITHOUT_SECRET, async () => {
      assert.equal(acceptedCodeMatches(forged, "9876543216", "123456"), false);
    });
    // With the secret set, production keeps the same-browser retry and still refuses the forgery.
    await withEnv({ NODE_ENV: "production" }, async () => {
      await rememberAcceptedLogin("9876543216", "123456", profile);
      assert.equal(await recallAcceptedLogin("9876543216", "123456", forged), null);
      assert.equal((await recallAcceptedLogin("9876543216", "123456", cookieFor("9876543216", "123456")))?.userId, "pm-1");
    });
  });

  it("consumes a continuation token once", async () => {
    const token = await issueContinuationToken("9876543210", profile);
    assert.ok(token);
    assert.equal((await consumeContinuationToken(token, "9876543210"))?.userId, "pm-1");
    assert.equal(await consumeContinuationToken(token, "9876543210"), null);
  });
});
