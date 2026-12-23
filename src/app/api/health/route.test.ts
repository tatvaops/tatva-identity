import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { GET } from "./route";

const env = process.env as Record<string, string | undefined>;
const realFetch = globalThis.fetch;

/** A made-up Supabase project. Its keys are fake: unsigned and JWT-shaped, only the ref and role matter. */
const PROJECT = "healthtestproject000";
const HOST = `${PROJECT}.supabase.co`;
/** Without `role`, the token carries no role claim at all. */
function fakeKey(ref: string, role?: string) {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "none" })}.${part({ ref, role })}.sig`;
}

/** Paths the route fetched. Only the database probe on the made-up project is answered, in-process; anything else fails. */
const probed: string[] = [];

before(() => {
  for (const name of ["VERCEL_REGION", "VERCEL_GIT_COMMIT_SHA", "SUPABASE_SERVICE_ROLE_KEY"]) delete env[name];
  env.NEXT_PUBLIC_SUPABASE_URL = `https://${HOST}`;
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY = fakeKey(PROJECT, "anon");
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname !== HOST || url.pathname !== "/rest/v1/platform_settings") {
      throw new Error(`Unexpected request to ${url.hostname}${url.pathname} in a unit test`);
    }
    probed.push(url.pathname);
    return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
});

after(() => {
  globalThis.fetch = realFetch;
});

describe("GET /api/health", () => {
  it("keeps its fields and says which case holds for the service-role key, never the key itself", async () => {
    const cases: ReadonlyArray<readonly [key: string | undefined, sessionKey: string, sessionConfigured: boolean]> = [
      [fakeKey(PROJECT, "service_role"), "ok", true],
      [undefined, "missing", false],
      ["   ", "missing", false],
      ["sb_secret_fake_0000000000000000000000", "not_a_jwt", false],
      [fakeKey("anotherproject000000", "service_role"), "other_project", false],
      // The project's own anon key, pasted in by mistake, and a token with no role.
      [fakeKey(PROJECT, "anon"), "not_service_role", false],
      [fakeKey(PROJECT), "not_service_role", false],
    ];
    for (const [key, sessionKey, sessionConfigured] of cases) {
      if (key === undefined) delete env.SUPABASE_SERVICE_ROLE_KEY;
      else env.SUPABASE_SERVICE_ROLE_KEY = key;
      const response = await GET();
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "no-store");
      const text = await response.text();
      const body = JSON.parse(text) as Record<string, unknown> & { database: Record<string, unknown> };
      assert.deepEqual(Object.keys(body), ["status", "database", "region", "commit", "sessionConfigured", "sessionKey"]);
      assert.equal(body.status, "ok");
      assert.deepEqual(Object.keys(body.database), ["reachable", "latencyMs", "error"]);
      assert.equal(body.database.reachable, true);
      assert.equal(body.database.error, null);
      assert.equal(body.region, null);
      assert.equal(body.commit, null);
      assert.equal(body.sessionKey, sessionKey);
      assert.equal(body.sessionConfigured, sessionConfigured, sessionKey);
      if (key?.trim()) assert.ok(!text.includes(key.trim()), "the key never appears in the answer");
      assert.ok(!text.includes(env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "-"), "nor does the anon key");
    }
    assert.equal(probed.length, cases.length, "one database probe per call and nothing else");
  });
});
