import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { discoveryCacheControl, hasSupabaseSessionCookie, PRIVATE_NO_STORE, PUBLIC_DISCOVERY_CACHE } from "./cache-policy";

describe("discovery cache policy", () => {
  it("caches publicly when there is no Supabase session cookie", () => {
    assert.equal(discoveryCacheControl([]), PUBLIC_DISCOVERY_CACHE);
    assert.equal(discoveryCacheControl(["tatva-locale", "tatva_auth_next"]), PUBLIC_DISCOVERY_CACHE);
    assert.equal(PUBLIC_DISCOVERY_CACHE, "public, s-maxage=60, stale-while-revalidate=300");
  });

  it("never stores a response for a signed-in request", () => {
    assert.equal(discoveryCacheControl(["sb-abcd1234-auth-token"]), PRIVATE_NO_STORE);
    assert.equal(discoveryCacheControl(["sb-abcd1234-auth-token.0", "sb-abcd1234-auth-token.1"]), PRIVATE_NO_STORE);
  });

  it("does not mistake unrelated cookies for a session", () => {
    assert.equal(hasSupabaseSessionCookie(["sb-abcd1234-auth-token-code-verifier"]), false);
    assert.equal(hasSupabaseSessionCookie(["auth-token"]), false);
  });
});
