import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { POST } from "./route";

const env = process.env as Record<string, string | undefined>;
const realFetch = globalThis.fetch;
/** Hosts of every outbound request the route tried, TatvaOps included. Each one throws: none may happen here. */
const attempted: string[] = [];

/** A made-up Supabase project. Its keys are fake: unsigned and JWT-shaped, only the ref and role matter. */
const PROJECT = "sendotptestproject00";
/** Without `role`, the token carries no role claim at all. */
function fakeKey(ref: string, role?: string) {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "none" })}.${part({ ref, role })}.sig`;
}
const USABLE_KEY = fakeKey(PROJECT, "service_role");
/** Service-role keys no session can start with here, the project's own anon key and a role-less token included. */
const UNUSABLE_KEYS = [
  undefined,
  "",
  "   ",
  "sb_secret_fake_0000000000000000000000",
  fakeKey("anotherproject000000", "service_role"),
  fakeKey(PROJECT, "anon"),
  fakeKey(PROJECT),
];
const NOT_CONFIGURED = { error: "Sign-in isn't set up on this site yet.", code: "SIGN_IN_NOT_CONFIGURED" };

before(() => {
  // Memory store; the made-up project's URL and anon key but no service-role key; WhatsApp sign-in forced on.
  for (const name of ["REDIS_URL", "SUPABASE_SERVICE_ROLE_KEY", "TATVA_VISION_OTP_ENABLED", "IDENTITI_LOCAL_OTP"]) {
    delete env[name];
  }
  env.NEXT_PUBLIC_SUPABASE_URL = `https://${PROJECT}.supabase.co`;
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY = fakeKey(PROJECT, "anon");
  env.TATVA_STACK = "dev";
  env.IDENTITI_WHATSAPP_SIGNIN = "on";
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    attempted.push(url.hostname);
    throw new Error(`Unexpected request to ${url.hostname} in a unit test`);
  }) as typeof fetch;
});

after(() => {
  globalThis.fetch = realFetch;
});

beforeEach(() => {
  attempted.length = 0;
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

function sendRequest(phone: string, headers: Record<string, string> = {}) {
  return new NextRequest("http://localhost/api/auth/whatsapp/send-otp", {
    method: "POST",
    headers: new Headers({ "content-type": "application/json", "x-forwarded-for": "203.0.113.30", ...headers }),
    body: JSON.stringify({ phone }),
  });
}

describe("POST /api/auth/whatsapp/send-otp on a deployment that cannot start sessions", () => {
  it("answers 503 SIGN_IN_NOT_CONFIGURED and asks TatvaOps for nothing, even with sign-in forced on", async () => {
    for (const key of UNUSABLE_KEYS) {
      await withEnv({ SUPABASE_SERVICE_ROLE_KEY: key }, async () => {
        const response = await POST(sendRequest("9876543220"));
        assert.equal(response.status, 503, JSON.stringify(key));
        assert.deepEqual(await response.json(), NOT_CONFIGURED);
      });
    }
    // No Supabase settings at all: the same answer.
    await withEnv({ NEXT_PUBLIC_SUPABASE_URL: undefined, NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined }, async () => {
      const response = await POST(sendRequest("9876543220"));
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), NOT_CONFIGURED);
    });
    assert.deepEqual(attempted, [], "no WhatsApp code was requested");
  });

  it("still refuses a cross-site or non-JSON request first", async () => {
    const crossSite = await POST(sendRequest("9876543221", { origin: "https://elsewhere.example" }));
    assert.equal(crossSite.status, 403);
    const notJson = await POST(
      new NextRequest("http://localhost/api/auth/whatsapp/send-otp", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: "phone=9876543221",
      }),
    );
    assert.equal(notJson.status, 415);
    assert.deepEqual(attempted, []);
  });

  it("answers before the rate limits, so the requests it turned away use up nobody's codes", async () => {
    // More than the 3 codes per 10 minutes one number may ask for.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await POST(sendRequest("9876543222"));
      assert.equal(response.status, 503);
    }
    // With a usable key and sign-in switched off, the same number gets past the rate limits to the switch.
    await withEnv({ SUPABASE_SERVICE_ROLE_KEY: USABLE_KEY, IDENTITI_WHATSAPP_SIGNIN: "off" }, async () => {
      const response = await POST(sendRequest("9876543222"));
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), { error: "Mobile sign-in is paused on this site.", code: "signin_paused" });
    });
    assert.deepEqual(attempted, []);
  });
});
