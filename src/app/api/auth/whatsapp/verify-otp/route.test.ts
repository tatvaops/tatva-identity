import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { OTP_ACCEPTED_COOKIE, rememberAcceptedLogin, signAcceptedCode } from "@/lib/auth/otp-continuation";
import { POST } from "./route";

const env = process.env as Record<string, string | undefined>;
const realFetch = globalThis.fetch;
/** Hosts of the outbound requests the route made, apart from Supabase's. All are answered in-process: nothing leaves this test. */
const sent: string[] = [];
/** Calls to the made-up Supabase project, each answered in-process with an error. */
let supabaseCalls = 0;
/** Codes TatvaOps sent and has not seen yet, as "phone:code". */
const unusedCodes = new Set<string>();

/** A made-up Supabase project. Its keys are fake: unsigned and JWT-shaped, only the ref and role matter. */
const SUPABASE_PROJECT = "verifyotptestproject";
const SUPABASE_HOST = `${SUPABASE_PROJECT}.supabase.co`;
/** Without `role`, the token carries no role claim at all. */
function fakeKey(ref: string, role?: string) {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "none" })}.${part({ ref, role })}.sig`;
}
const NOT_CONFIGURED = { error: "Sign-in isn't set up on this site yet.", code: "SIGN_IN_NOT_CONFIGURED" };

const profile = {
  token: "access-token-value-long",
  refreshToken: "refresh-token-value-long",
  userId: "pm-1",
  email: null,
  displayName: "Asha",
  avatarUrl: null,
  phone: "9876543210",
};

before(() => {
  // Memory store; WhatsApp sign-in on, Dev TatvaOps stack. Supabase has the made-up project's fake keys, so sign-in is
  // open, but that project answers every call with an error, so the session step never starts a session.
  for (const name of ["REDIS_URL", "TATVA_VISION_OTP_ENABLED"]) {
    delete env[name];
  }
  env.NEXT_PUBLIC_SUPABASE_URL = `https://${SUPABASE_HOST}`;
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY = fakeKey(SUPABASE_PROJECT, "anon");
  env.SUPABASE_SERVICE_ROLE_KEY = fakeKey(SUPABASE_PROJECT, "service_role");
  env.OTP_HMAC_SECRET = "route-test-secret";
  env.TATVA_TOKEN_ENCRYPTION_KEY = "c".repeat(64);
  env.TATVA_STACK = "dev";
  env.IDENTITI_WHATSAPP_SIGNIN = "on";
  // TatvaOps accepts a code it sent once, and refuses it after that, as it does once a code has been used.
  // Any other request fails the test.
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname === SUPABASE_HOST) {
      supabaseCalls += 1;
      return new Response(JSON.stringify({ message: "No Supabase in a unit test" }), {
        status: 503,
        headers: { "content-type": "application/json" },
      });
    }
    sent.push(url.hostname);
    if (!url.hostname.endsWith(".withtatva.ai")) throw new Error(`Unexpected request to ${url.hostname} in a unit test`);
    const { phoneNumber, otp } = JSON.parse(String(init?.body ?? "{}")) as { phoneNumber?: string; otp?: string };
    if (unusedCodes.delete(`${phoneNumber}:${otp}`)) {
      const user = { _id: "pm-1", fullName: "Asha", phone: phoneNumber };
      return new Response(JSON.stringify({ success: true, data: { token: profile.token, refreshToken: profile.refreshToken, user } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ success: false, message: "OTP expired or already used" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
});

after(() => {
  globalThis.fetch = realFetch;
});

beforeEach(() => {
  sent.length = 0;
  supabaseCalls = 0;
});

/** Runs `run` with these variables (undefined removes one), then puts the old values back. */
async function withEnv(vars: Record<string, string | undefined>, run: () => Promise<void>) {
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

/** An accepted cookie signed with the dev-only key in the source, which anyone can make. */
function publicKeyCookie(digits: string, code: string) {
  const exp = Date.now() + 60_000;
  return `${exp}.${createHmac("sha256", "tatva-otp-proof-dev-only").update(`${digits}:${code}:${exp}`).digest("hex")}`;
}

function verifyRequest(phone: string, code: string, ip: string, acceptedCookie?: string | null) {
  const headers = new Headers({ "content-type": "application/json", "x-forwarded-for": ip });
  if (acceptedCookie) headers.set("cookie", `${OTP_ACCEPTED_COOKIE}=${acceptedCookie}`);
  return new NextRequest("http://localhost/api/auth/whatsapp/verify-otp", {
    method: "POST",
    headers,
    body: JSON.stringify({ phone, code }),
  });
}

describe("POST /api/auth/whatsapp/verify-otp after a code was accepted", () => {
  it("sends the used code from a second browser to TatvaOps, which refuses it every time", async () => {
    await rememberAcceptedLogin("9876543210", "123456", profile);
    // No cookie, or the accepted cookie for another code or another number.
    for (const cookie of [undefined, signAcceptedCode("9876543210", "654321"), signAcceptedCode("9876543211", "123456")]) {
      const response = await POST(verifyRequest("9876543210", "123456", "203.0.113.10", cookie));
      assert.equal(response.status, 401);
      const body = (await response.json()) as { error?: string };
      assert.match(body.error ?? "", /already used or expired/);
    }
    assert.equal(sent.length, 3, "each try was checked with TatvaOps");
  });

  it("lets the browser holding the signed cookie retry without asking TatvaOps again until a session starts", async () => {
    await rememberAcceptedLogin("9876543212", "123456", profile);
    const cookie = signAcceptedCode("9876543212", "123456");
    // Supabase answers every call with an error here, so no session starts: each time the route hands back its
    // continuation retry and keeps the remembered login for the next try.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await POST(verifyRequest("9876543212", "123456", "203.0.113.11", cookie));
      assert.equal(response.status, 200);
      const body = (await response.json()) as { sessionReady?: boolean; retryable?: boolean };
      assert.equal(body.sessionReady, false);
      assert.equal(body.retryable, true);
    }
    assert.equal(sent.length, 0);
  });

  it("lets only one of that browser's retries sent together use the remembered login", async () => {
    await rememberAcceptedLogin("9876543213", "123456", profile);
    const cookie = signAcceptedCode("9876543213", "123456");
    const responses = await Promise.all(
      ["203.0.113.21", "203.0.113.22", "203.0.113.23"].map((ip) => POST(verifyRequest("9876543213", "123456", ip, cookie))),
    );
    // One finished from the remembered login (its session cannot start here, so it got the continuation retry).
    // The others were checked with TatvaOps, which refused the used code.
    assert.deepEqual(responses.map((response) => response.status).sort(), [200, 401, 401]);
    assert.equal(sent.length, 2);
  });
});

describe("POST /api/auth/whatsapp/verify-otp in production without OTP_HMAC_SECRET", () => {
  it("still signs in with TatvaOps, but sets no accepted cookie and remembers nothing", async () => {
    await withEnv({ NODE_ENV: "production", OTP_HMAC_SECRET: undefined }, async () => {
      unusedCodes.add("9876543214:123456");
      const first = await POST(verifyRequest("9876543214", "123456", "203.0.113.14"));
      // TatvaOps accepted the code and the route went on to the session step, which cannot start here.
      assert.equal(first.status, 200);
      const body = (await first.json()) as { retryable?: boolean; continuationToken?: string };
      assert.equal(body.retryable, true);
      assert.ok(body.continuationToken);
      assert.equal(first.cookies.get(OTP_ACCEPTED_COOKIE), undefined);
      // The same code again, bare or with a cookie signed with the public dev-only key, goes to TatvaOps, which refuses it.
      for (const cookie of [undefined, publicKeyCookie("9876543214", "123456")]) {
        const again = await POST(verifyRequest("9876543214", "123456", "203.0.113.14", cookie));
        assert.equal(again.status, 401);
      }
      assert.equal(sent.length, 3);
    });
  });
});

describe("POST /api/auth/whatsapp/verify-otp on a deployment that cannot start sessions", () => {
  /** Service-role keys no session can start with here, the project's own anon key and a role-less token included. */
  const unusableKeys = [
    undefined,
    "",
    "   ",
    "sb_secret_fake_0000000000000000000000",
    fakeKey("anotherproject000000", "service_role"),
    fakeKey(SUPABASE_PROJECT, "anon"),
    fakeKey(SUPABASE_PROJECT),
  ];

  function postVerify(body: Record<string, string>, headers: Record<string, string>) {
    return POST(
      new NextRequest("http://localhost/api/auth/whatsapp/verify-otp", {
        method: "POST",
        headers: new Headers(headers),
        body: JSON.stringify(body),
      }),
    );
  }

  it("answers 503 SIGN_IN_NOT_CONFIGURED before TatvaOps, the rate limits or a remembered login", async () => {
    await rememberAcceptedLogin("9876543215", "123456", profile);
    const cookie = signAcceptedCode("9876543215", "123456");
    for (const key of unusableKeys) {
      await withEnv({ SUPABASE_SERVICE_ROLE_KEY: key }, async () => {
        // A new code, and the retry of the browser holding the accepted cookie.
        for (const request of [verifyRequest("9876543215", "654321", "203.0.113.15"), verifyRequest("9876543215", "123456", "203.0.113.15", cookie)]) {
          const response = await POST(request);
          assert.equal(response.status, 503, JSON.stringify(key));
          assert.deepEqual(await response.json(), NOT_CONFIGURED);
        }
      });
    }
    assert.equal(sent.length, 0, "TatvaOps was never asked");
    assert.equal(supabaseCalls, 0);
    // Those fourteen refusals used up none of this number's and address's ten attempts per 15 minutes, and the remembered
    // login is still there: with the key usable again, that browser's retry finishes from it without asking TatvaOps.
    const retry = await POST(verifyRequest("9876543215", "123456", "203.0.113.15", cookie));
    assert.equal(retry.status, 200);
    assert.equal(((await retry.json()) as { retryable?: boolean }).retryable, true);
    assert.equal(sent.length, 0);
  });

  it("leaves a continuation token unused, so it still finishes the sign-in once the key is usable", async () => {
    await rememberAcceptedLogin("9876543216", "123456", profile);
    const first = await POST(verifyRequest("9876543216", "123456", "203.0.113.16", signAcceptedCode("9876543216", "123456")));
    const { continuationToken } = (await first.json()) as { continuationToken?: string };
    assert.ok(continuationToken);
    const json = { "content-type": "application/json", "x-forwarded-for": "203.0.113.16" };
    await withEnv({ SUPABASE_SERVICE_ROLE_KEY: undefined }, async () => {
      const paused = await postVerify({ phone: "9876543216", continuationToken }, json);
      assert.equal(paused.status, 503);
      assert.deepEqual(await paused.json(), NOT_CONFIGURED);
    });
    const resumed = await postVerify({ phone: "9876543216", continuationToken }, json);
    assert.equal(resumed.status, 200, "the refused request did not use the token up");
    assert.equal(((await resumed.json()) as { retryable?: boolean }).retryable, true);
    assert.equal(sent.length, 0);
  });

  it("still refuses a cross-site or non-JSON request first", async () => {
    await withEnv({ SUPABASE_SERVICE_ROLE_KEY: undefined }, async () => {
      const body = { phone: "9876543217", code: "123456" };
      const crossSite = await postVerify(body, { "content-type": "application/json", origin: "https://elsewhere.example" });
      assert.equal(crossSite.status, 403);
      const notJson = await postVerify(body, { "content-type": "text/plain" });
      assert.equal(notJson.status, 415);
    });
    assert.equal(sent.length, 0);
  });
});
