import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { OTP_ACCEPTED_COOKIE, rememberAcceptedLogin, signAcceptedCode } from "@/lib/auth/otp-continuation";
import { POST } from "./route";

const env = process.env as Record<string, string | undefined>;
const realFetch = globalThis.fetch;
/** Hosts of the outbound requests the route made. All are answered in-process: nothing leaves this test. */
const sent: string[] = [];
/** Codes TatvaOps sent and has not seen yet, as "phone:code". */
const unusedCodes = new Set<string>();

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
  // Memory store; no Supabase, so the session step stops before any request; WhatsApp sign-in on, Dev TatvaOps stack.
  for (const name of ["REDIS_URL", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "TATVA_VISION_OTP_ENABLED"]) {
    delete env[name];
  }
  env.OTP_HMAC_SECRET = "route-test-secret";
  env.TATVA_TOKEN_ENCRYPTION_KEY = "c".repeat(64);
  env.TATVA_STACK = "dev";
  env.IDENTITI_WHATSAPP_SIGNIN = "on";
  // TatvaOps accepts a code it sent once, and refuses it after that, as it does once a code has been used.
  // Any other request fails the test.
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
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
    // Supabase is not configured here, so no session starts: each time the route hands back its continuation
    // retry and keeps the remembered login for the next try.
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
