import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it, type TestContext } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import type { PmIdentityRow, StoredTatvaTokens } from "@/lib/auth/pm-identity";
import { loadNearbyTatvaVendors, type NearbyTatvaVendorDeps } from "@/lib/tatva-ops/linked-vendor";
import {
  resolveTatvaCallerSession,
  tatvaSessionLogKey,
  type RefreshedTatvaTokens,
  type SignedInMember,
  type TatvaCallerSession,
  type TatvaCallerSessionDeps,
} from "@/lib/tatva-ops/session";
import {
  TATVA_OPS_ACCESS_COOKIE,
  TATVA_OPS_ISSUER_COOKIE,
  TATVA_OPS_REFRESH_COOKIE,
  TATVA_OPS_SESSION_COOKIES,
  TATVA_OPS_USER_COOKIE,
  attachTatvaOpsSessionCookies,
  clearTatvaOpsSessionCookies,
  endTatvaOpsSession,
  signOutWithTatvaOps,
  type TatvaOpsSession,
} from "@/lib/tatva-ops/session-cookies";

/**
 * The TatvaOps session belongs to the signed-in member: its TatvaOps user is the
 * one bound to the member's profile, and cookies a member can edit never choose
 * it. Everything runs on stand-ins: nothing reaches a database or TatvaOps.
 * These tests run on the Dev stack, so Dev tokens pass and Prod tokens do not.
 */

const ISSUER = "devopsapi.withtatva.ai";
const PROFILE = "3f0c7c1e-6a4b-4b53-9a0e-2f5c1d7e8a90";
const OTHER_PROFILE = "9b2d4e6f-1a3c-4e5f-8a7b-0c1d2e3f4a5b";
const BOUND = "6aad08e3674a0e84b6a26aa2";
const FORGED = "6aad08e3674a0e84b6a26bb9";
const PHONE = "919876543210";
const ADMIN = { standIn: "service role client" } as unknown as SupabaseClient;
const MEMBER: SignedInMember = { id: PROFILE };
/** Stand-in keys for the ids in warnings. */
const LOG_KEY = Buffer.alloc(32, 7);
const OTHER_LOG_KEY = Buffer.alloc(32, 9);

const NOW_S = Math.floor(Date.now() / 1000);
/** An unsigned JWT-shaped token with these claims. */
function jwtWith(claims: Record<string, unknown>): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "HS256", typ: "JWT" })}.${part(claims)}.signature`;
}
/** Only its issuer and expiry matter here: its subject is not a TatvaOps user id. */
function jwt(iss: string, exp: number, sub: string): string {
  return jwtWith({ iss, exp, sub });
}
const LIVE_TOKEN = jwt(ISSUER, NOW_S + 3600, "live");
const EXPIRED_TOKEN = jwt(ISSUER, NOW_S - 60, "expired");
const REFRESHED_TOKEN = jwt(ISSUER, NOW_S + 7200, "refreshed");
const PROD_TOKEN = jwt("https://opsapi.withtatva.ai", NOW_S + 3600, "prod");
const REFRESH_TOKEN = "refresh-token-0123456789-abcdef";
const ROTATED_REFRESH_TOKEN = "refresh-token-rotated-0123456789";

function cookie(userId: string | null, overrides: Partial<TatvaOpsSession> = {}): TatvaOpsSession {
  return { accessToken: LIVE_TOKEN, refreshToken: null, userId, issuer: ISSUER, ...overrides };
}

function binding(pmUserId: string, overrides: Partial<PmIdentityRow> = {}): PmIdentityRow {
  return { profile_id: PROFILE, pm_issuer: ISSUER, pm_user_id: pmUserId, phone_e164: `+${PHONE}`, ...overrides };
}

type Setup = {
  member?: SignedInMember | null;
  cookie?: TatvaOpsSession | null;
  admin?: SupabaseClient | null;
  binding?: PmIdentityRow | null | "unavailable";
  stored?: StoredTatvaTokens | null;
  refreshed?: RefreshedTatvaTokens | null;
  logKey?: Buffer | null;
};

/** Stand-in dependencies that record every read and write. Defaults: the member, their binding, matching cookies. */
function harness(setup: Setup = {}) {
  const calls = {
    getUser: 0,
    findBinding: [] as string[],
    loadTokens: [] as Array<[string, string]>,
    storeTokens: [] as Array<Parameters<TatvaCallerSessionDeps["storeTokens"]>[1]>,
    refresh: [] as string[],
  };
  const given = <K extends keyof Setup>(key: K, fallback: Setup[K]): Setup[K] => (key in setup ? setup[key] : fallback);
  const deps: TatvaCallerSessionDeps = {
    getUser: async () => {
      calls.getUser += 1;
      return given("member", MEMBER) ?? null;
    },
    readCookies: async () => given("cookie", cookie(BOUND)) ?? null,
    admin: given("admin", ADMIN) ?? null,
    findBinding: async (_admin, profileId) => {
      calls.findBinding.push(profileId);
      return given("binding", binding(BOUND)) ?? null;
    },
    loadTokens: async (_admin, issuer, pmUserId) => {
      calls.loadTokens.push([issuer, pmUserId]);
      return setup.stored ?? null;
    },
    storeTokens: async (_admin, row) => {
      calls.storeTokens.push(row);
    },
    refresh: async (refreshToken) => {
      calls.refresh.push(refreshToken);
      return setup.refreshed ?? null;
    },
    logKey: given("logKey", LOG_KEY) ?? null,
  };
  return { deps, calls };
}

/** The fields of one structured log line. */
function parsed(line: string | undefined): Record<string, unknown> {
  return JSON.parse(line ?? "{}") as Record<string, unknown>;
}

/** The structured log lines written with console.warn while `run` runs. */
async function warnings<T>(t: TestContext, run: () => Promise<T>): Promise<{ result: T; lines: string[] }> {
  const lines: string[] = [];
  t.mock.method(console, "warn", (line: unknown) => {
    lines.push(String(line));
  });
  const result = await run();
  return { result, lines };
}

/** Nearby-vendor reads that record each address lookup and answer with no address. */
function nearbyReads(loadSession: NearbyTatvaVendorDeps["loadSession"]) {
  const asked: Array<{ userId: string; options: unknown }> = [];
  const deps: NearbyTatvaVendorDeps = {
    loadSession,
    fetchAddress: async (userId, options) => {
      asked.push({ userId, options });
      return null;
    },
    listVendors: async () => {
      throw new Error("The vendor directory is not read without an address.");
    },
  };
  return { deps, asked };
}

describe("loadTatvaCallerSession", () => {
  it("refuses a forged user cookie, and loads nothing for the forged id", async (t) => {
    const { deps, calls } = harness({ cookie: cookie(FORGED) });
    const { result, lines } = await warnings(t, () => resolveTatvaCallerSession(deps));
    assert.equal(result, null);
    assert.deepEqual(calls.loadTokens, []);
    assert.deepEqual(calls.storeTokens, []);
    assert.deepEqual(calls.refresh, []);

    assert.equal(lines.length, 1);
    const logged = JSON.parse(lines[0] ?? "{}") as Record<string, unknown>;
    assert.equal(logged.event, "tatva.session_mismatch");
    assert.equal(logged.level, "warn");
    assert.equal(logged.reason, "user_mismatch");
    assert.equal(typeof logged.claimed_user_ref, "string");
    assert.equal(typeof logged.bound_user_ref, "string");
    assert.notEqual(logged.claimed_user_ref, logged.bound_user_ref);
    for (const raw of [FORGED, BOUND, PROFILE, LIVE_TOKEN, PHONE.slice(2)]) {
      assert.ok(!lines[0]?.includes(raw), `the warning must not carry ${raw}`);
    }
  });

  it("makes no address lookup for a forged user cookie", async (t) => {
    const { deps } = harness({ cookie: cookie(FORGED) });
    const nearby = nearbyReads(() => resolveTatvaCallerSession(deps));
    const { result } = await warnings(t, () => loadNearbyTatvaVendors(8, nearby.deps));
    assert.deepEqual(result, []);
    assert.deepEqual(nearby.asked, []);
  });

  it("gives the TatvaOps user bound to the member when the cookies agree", async () => {
    const { deps, calls } = harness();
    const session = await resolveTatvaCallerSession(deps);
    assert.deepEqual(session, {
      accessToken: LIVE_TOKEN,
      refreshToken: null,
      userId: BOUND,
      issuer: ISSUER,
      phoneDigits: "9876543210",
      profileId: PROFILE,
    } satisfies TatvaCallerSession);
    assert.deepEqual(calls.findBinding, [PROFILE]);
    assert.deepEqual(calls.loadTokens, [[ISSUER, BOUND]]);
    assert.deepEqual(calls.storeTokens, []);
  });

  it("looks up the address of the bound TatvaOps user only", async () => {
    const { deps } = harness();
    const nearby = nearbyReads(() => resolveTatvaCallerSession(deps));
    assert.deepEqual(await loadNearbyTatvaVendors(8, nearby.deps), []);
    assert.deepEqual(nearby.asked, [{ userId: BOUND, options: { accessToken: LIVE_TOKEN, useUsersKey: true } }]);
  });

  it("uses the bound id, never a cookie value, when the cookie names no user", async () => {
    const { deps, calls } = harness({ cookie: cookie(null) });
    const session = await resolveTatvaCallerSession(deps);
    assert.equal(session?.userId, BOUND);
    assert.deepEqual(calls.loadTokens, [[ISSUER, BOUND]]);
  });

  it("is null without a signed-in member, and reads nothing", async (t) => {
    const { deps, calls } = harness({ member: null });
    const { result, lines } = await warnings(t, () => resolveTatvaCallerSession(deps));
    assert.equal(result, null);
    assert.deepEqual(calls.findBinding, []);
    assert.deepEqual(calls.loadTokens, []);
    assert.deepEqual(lines, []);
  });

  it("is null without TatvaOps cookies for this stack, and never asks Supabase for the member", async (t) => {
    const { deps, calls } = harness({ cookie: null });
    const { result, lines } = await warnings(t, () => resolveTatvaCallerSession(deps));
    assert.equal(result, null);
    // The cookies are read first: members without them cost no Supabase Auth call.
    assert.equal(calls.getUser, 0);
    assert.deepEqual(calls.findBinding, []);
    assert.deepEqual(lines, []);
  });

  it("fails closed without a binding, without its table, or without the service role", async (t) => {
    const cases: Array<[Setup, string]> = [
      [{ binding: null }, "no_binding"],
      [{ binding: "unavailable" }, "binding_unavailable"],
      [{ admin: null }, "no_admin_client"],
    ];
    for (const [setup, reason] of cases) {
      const { deps, calls } = harness(setup);
      const { result, lines } = await warnings(t, () => resolveTatvaCallerSession(deps));
      assert.equal(result, null, reason);
      assert.deepEqual(calls.loadTokens, [], reason);
      const logged = JSON.parse(lines.at(-1) ?? "{}") as Record<string, unknown>;
      assert.equal(logged.event, "tatva.session_mismatch", reason);
      assert.equal(logged.reason, reason);
    }
  });

  it("refuses a binding recorded by the other stack", async (t) => {
    const { deps, calls } = harness({ binding: binding(BOUND, { pm_issuer: "opsapi.withtatva.ai" }) });
    const { result, lines } = await warnings(t, () => resolveTatvaCallerSession(deps));
    assert.equal(result, null);
    assert.deepEqual(calls.loadTokens, []);
    assert.equal((JSON.parse(lines[0] ?? "{}") as Record<string, unknown>).reason, "issuer_mismatch");
  });

  it("refuses a binding row that belongs to another profile", async (t) => {
    const { deps, calls } = harness({ binding: binding(BOUND, { profile_id: OTHER_PROFILE }) });
    const { result, lines } = await warnings(t, () => resolveTatvaCallerSession(deps));
    assert.equal(result, null);
    assert.deepEqual(calls.loadTokens, []);
    assert.equal((JSON.parse(lines[0] ?? "{}") as Record<string, unknown>).reason, "profile_mismatch");
  });

  it("refreshes an expiring token and stores the new tokens under the bound id", async () => {
    const cases: Setup[] = [
      // Stored tokens for the bound user, cookies that agree.
      { cookie: cookie(BOUND), stored: { accessToken: EXPIRED_TOKEN, refreshToken: REFRESH_TOKEN } },
      // Tokens only in the cookies, which name no user.
      { cookie: cookie(null, { accessToken: EXPIRED_TOKEN, refreshToken: REFRESH_TOKEN }), stored: null },
    ];
    for (const setup of cases) {
      const { deps, calls } = harness({
        ...setup,
        refreshed: { accessToken: REFRESHED_TOKEN, refreshToken: ROTATED_REFRESH_TOKEN, userId: BOUND },
      });
      const session = await resolveTatvaCallerSession(deps);
      assert.equal(session?.userId, BOUND);
      assert.equal(session?.accessToken, REFRESHED_TOKEN);
      assert.equal(session?.refreshToken, ROTATED_REFRESH_TOKEN);
      assert.deepEqual(calls.refresh, [REFRESH_TOKEN]);
      assert.deepEqual(calls.storeTokens, [
        { issuer: ISSUER, pmUserId: BOUND, accessToken: REFRESHED_TOKEN, refreshToken: ROTATED_REFRESH_TOKEN },
      ]);
    }
  });

  it("still refuses a token minted on the other stack, stored or refreshed", async () => {
    const stored = harness({ stored: { accessToken: PROD_TOKEN, refreshToken: null } });
    assert.equal(await resolveTatvaCallerSession(stored.deps), null);

    const refreshed = harness({
      stored: { accessToken: EXPIRED_TOKEN, refreshToken: REFRESH_TOKEN },
      refreshed: { accessToken: PROD_TOKEN, refreshToken: ROTATED_REFRESH_TOKEN, userId: null },
    });
    assert.equal(await resolveTatvaCallerSession(refreshed.deps), null);
    assert.deepEqual(refreshed.calls.storeTokens, []);
  });

  it("never pairs a stored access token with a refresh token left in the cookies", async () => {
    // The stored row has no refresh token; the cookie still holds one, perhaps
    // from whoever used this browser before.
    const { deps, calls } = harness({
      cookie: cookie(BOUND, { refreshToken: REFRESH_TOKEN }),
      stored: { accessToken: EXPIRED_TOKEN, refreshToken: null },
      refreshed: { accessToken: REFRESHED_TOKEN, refreshToken: ROTATED_REFRESH_TOKEN, userId: BOUND },
    });
    const session = await resolveTatvaCallerSession(deps);
    assert.deepEqual(calls.refresh, []);
    assert.deepEqual(calls.storeTokens, []);
    assert.equal(session?.accessToken, EXPIRED_TOKEN);
    assert.equal(session?.refreshToken, null);
  });

  it("refuses a refresh that answers for another TatvaOps user, and stores nothing", async (t) => {
    const { deps, calls } = harness({
      stored: { accessToken: EXPIRED_TOKEN, refreshToken: REFRESH_TOKEN },
      refreshed: { accessToken: REFRESHED_TOKEN, refreshToken: ROTATED_REFRESH_TOKEN, userId: FORGED },
    });
    const { result, lines } = await warnings(t, () => resolveTatvaCallerSession(deps));
    assert.equal(result, null);
    assert.deepEqual(calls.refresh, [REFRESH_TOKEN]);
    assert.deepEqual(calls.storeTokens, []);
    assert.equal(lines.length, 1);
    assert.equal(parsed(lines[0]).reason, "token_user_mismatch");
    for (const raw of [FORGED, BOUND, REFRESHED_TOKEN, ROTATED_REFRESH_TOKEN]) {
      assert.ok(!lines[0]?.includes(raw), `the warning must not carry ${raw}`);
    }
  });

  it("refuses tokens whose claims name another TatvaOps user, before using or refreshing them", async (t) => {
    const cases: Array<{ name: string; setup: Setup; refreshes: string[] }> = [
      {
        name: "a live stored token",
        setup: { stored: { accessToken: jwtWith({ iss: ISSUER, exp: NOW_S + 3600, userId: FORGED }), refreshToken: null } },
        refreshes: [],
      },
      {
        name: "an expiring stored token, which is not refreshed",
        setup: {
          stored: { accessToken: jwtWith({ iss: ISSUER, exp: NOW_S - 60, sub: FORGED }), refreshToken: REFRESH_TOKEN },
          refreshed: { accessToken: REFRESHED_TOKEN, refreshToken: ROTATED_REFRESH_TOKEN, userId: null },
        },
        refreshes: [],
      },
      {
        name: "a cookie token",
        setup: { cookie: cookie(BOUND, { accessToken: jwtWith({ iss: ISSUER, exp: NOW_S + 3600, _id: FORGED }) }) },
        refreshes: [],
      },
      {
        name: "a refreshed token",
        setup: {
          stored: { accessToken: EXPIRED_TOKEN, refreshToken: REFRESH_TOKEN },
          refreshed: {
            accessToken: jwtWith({ iss: ISSUER, exp: NOW_S + 7200, id: FORGED }),
            refreshToken: ROTATED_REFRESH_TOKEN,
            userId: null,
          },
        },
        refreshes: [REFRESH_TOKEN],
      },
    ];
    for (const { name, setup, refreshes } of cases) {
      const { deps, calls } = harness(setup);
      const { result, lines } = await warnings(t, () => resolveTatvaCallerSession(deps));
      assert.equal(result, null, name);
      assert.deepEqual(calls.refresh, refreshes, name);
      assert.deepEqual(calls.storeTokens, [], name);
      const logged = parsed(lines.at(-1));
      assert.equal(logged.reason, "token_user_mismatch", name);
      assert.notEqual(logged.claimed_user_ref, logged.bound_user_ref, name);
    }
  });

  it("accepts tokens whose claims name the bound user, or no TatvaOps user at all", async () => {
    const live = NOW_S + 3600;
    for (const accessToken of [
      jwtWith({ iss: ISSUER, exp: live, sub: BOUND }),
      // Any claim naming the bound user is enough; ids that are not TatvaOps user ids do not count.
      jwtWith({ iss: ISSUER, exp: live, sub: "pm-user", id: "session-7", userId: BOUND.toUpperCase() }),
      jwtWith({ iss: ISSUER, exp: live, sub: "+919876543210" }),
      "opaque-access-token-0123456789",
    ]) {
      const { deps } = harness({ stored: { accessToken, refreshToken: null } });
      const session = await resolveTatvaCallerSession(deps);
      assert.equal(session?.userId, BOUND, accessToken);
      assert.equal(session?.accessToken, accessToken);
    }
  });

  it("takes the WhatsApp number from the binding, not from the Supabase account", async () => {
    // The account still has the number it was created with; the binding has
    // the number TatvaOps verified at the latest sign-in.
    const accountWithOldNumber = { id: PROFILE, phone: PHONE };
    const { deps } = harness({
      member: accountWithOldNumber,
      binding: binding(BOUND, { phone_e164: "+919123456789" }),
    });
    const session = await resolveTatvaCallerSession(deps);
    assert.equal(session?.phoneDigits, "9123456789");
  });

  it("keys the ids in the warning, so nobody can check them against guessed ids", async (t) => {
    const refusal = async (logKey: Buffer | null) => {
      const { deps } = harness({ cookie: cookie(FORGED), logKey });
      const { lines } = await warnings(t, () => resolveTatvaCallerSession(deps));
      return parsed(lines[0]);
    };
    const first = await refusal(LOG_KEY);
    const again = await refusal(LOG_KEY);
    const otherKey = await refusal(OTHER_LOG_KEY);
    const noKey = await refusal(null);

    // Under one key the same id gives the same reference, so warnings can be matched up.
    assert.equal(first.claimed_user_ref, again.claimed_user_ref);
    assert.equal(first.profile_ref, again.profile_ref);
    // Another key gives other references, and none is a plain hash of the id.
    assert.notEqual(first.claimed_user_ref, otherKey.claimed_user_ref);
    assert.notEqual(first.profile_ref, otherKey.profile_ref);
    const plain = (id: string) => createHash("sha256").update(`tatva-session:${id}`).digest("base64url").slice(0, 12);
    assert.notEqual(first.claimed_user_ref, plain(FORGED));
    assert.notEqual(first.bound_user_ref, plain(BOUND));
    assert.notEqual(first.profile_ref, plain(PROFILE));
    // Without a key: the reason and the issuers, and no ids at all.
    assert.equal(noKey.reason, "user_mismatch");
    assert.equal(noKey.issuer, ISSUER);
    assert.equal(noKey.bound_issuer, ISSUER);
    assert.equal(noKey.profile_ref, null);
    assert.equal(noKey.claimed_user_ref, null);
    assert.equal(noKey.bound_user_ref, null);
  });

  it("derives the log key from TATVA_TOKEN_ENCRYPTION_KEY, and has none without it", () => {
    assert.equal(tatvaSessionLogKey({}), null);
    assert.equal(tatvaSessionLogKey({ TATVA_TOKEN_ENCRYPTION_KEY: "   " }), null);
    const secret = "ab".repeat(32);
    const key = tatvaSessionLogKey({ TATVA_TOKEN_ENCRYPTION_KEY: secret });
    assert.equal(key?.length, 32);
    assert.deepEqual(tatvaSessionLogKey({ TATVA_TOKEN_ENCRYPTION_KEY: ` ${secret} ` }), key);
    // Its own key, not the encryption key itself.
    assert.notDeepEqual(key, Buffer.from(secret, "hex"));
    assert.notDeepEqual(tatvaSessionLogKey({ TATVA_TOKEN_ENCRYPTION_KEY: "cd".repeat(32) }), key);
  });
});

describe("loadNearbyTatvaVendors", () => {
  it("never asks for an address, with the users key or otherwise, without a binding", async () => {
    const unbound: TatvaCallerSession = {
      accessToken: LIVE_TOKEN,
      refreshToken: null,
      userId: FORGED,
      issuer: ISSUER,
      phoneDigits: null,
      profileId: "",
    };
    for (const session of [null, unbound]) {
      const nearby = nearbyReads(async () => session);
      assert.deepEqual(await loadNearbyTatvaVendors(8, nearby.deps), []);
      assert.deepEqual(nearby.asked, []);
    }
  });
});

/** A cookie jar that records deletions. Its user cookie names someone else, which must not matter. */
function jar(failOn?: string) {
  const deleted: string[] = [];
  const store = {
    get: (name: string) => (name === TATVA_OPS_USER_COOKIE ? { name, value: FORGED } : undefined),
    delete: (name: string) => {
      if (name === failOn) throw new Error("This cookie cannot be changed here.");
      deleted.push(name);
    },
  };
  return { deleted, store };
}
const ALL_COOKIES = [...TATVA_OPS_SESSION_COOKIES].sort();

describe("endTatvaOpsSession", () => {
  it("clears all four cookies and deletes the token row of the member's own binding", async () => {
    const cookies = jar();
    const removed: unknown[][] = [];
    await endTatvaOpsSession({
      profileId: PROFILE,
      cookieStore: cookies.store,
      admin: ADMIN,
      findBinding: async (_admin, profileId) => binding(BOUND, { profile_id: profileId }),
      deleteTokens: async (admin, issuer, pmUserId) => {
        removed.push([admin, issuer, pmUserId]);
      },
    });
    assert.deepEqual([...cookies.deleted].sort(), ALL_COOKIES);
    assert.equal(ALL_COOKIES.length, 4);
    assert.deepEqual(removed, [[ADMIN, ISSUER, BOUND]]);
  });

  it("clears the cookies, and does not throw, when deleting the token row throws", async (t) => {
    const cookies = jar();
    let attempts = 0;
    const { lines } = await warnings(t, () =>
      endTatvaOpsSession({
        profileId: PROFILE,
        cookieStore: cookies.store,
        admin: ADMIN,
        findBinding: async () => binding(BOUND),
        deleteTokens: async () => {
          attempts += 1;
          throw new Error("The database did not answer.");
        },
      }),
    );
    assert.equal(attempts, 1);
    assert.deepEqual([...cookies.deleted].sort(), ALL_COOKIES);
    assert.equal(lines.length, 1);
    const logged = JSON.parse(lines[0] ?? "{}") as Record<string, unknown>;
    assert.equal(logged.event, "tatva.session_end_failed");
    assert.equal(logged.step, "delete_tokens");
  });

  it("keeps clearing the other cookies when one cannot be deleted", async (t) => {
    const [stuck, ...rest] = TATVA_OPS_SESSION_COOKIES;
    const cookies = jar(stuck);
    const removed: string[] = [];
    await warnings(t, () =>
      endTatvaOpsSession({
        profileId: PROFILE,
        cookieStore: cookies.store,
        admin: ADMIN,
        findBinding: async () => binding(BOUND),
        deleteTokens: async (_admin, _issuer, pmUserId) => {
          removed.push(pmUserId);
        },
      }),
    );
    assert.deepEqual([...cookies.deleted].sort(), [...rest].sort());
    assert.deepEqual(removed, [BOUND]);
  });

  it("never throws, even where the request's cookies cannot be reached", async (t) => {
    // Outside a request, next/headers cookies() throws; sign-out must still go on.
    const { lines } = await warnings(t, () => endTatvaOpsSession({ profileId: null }));
    assert.equal(lines.length, 1);
    const logged = JSON.parse(lines[0] ?? "{}") as Record<string, unknown>;
    assert.equal(logged.event, "tatva.session_end_failed");
    assert.equal(logged.step, "read_cookies");
  });

  it("deletes no token row without a member, a binding, its table or the service role", async () => {
    const cases: Array<{ profileId: string | null; admin: SupabaseClient | null; found: PmIdentityRow | null | "unavailable" }> = [
      { profileId: null, admin: ADMIN, found: binding(BOUND) },
      { profileId: PROFILE, admin: ADMIN, found: null },
      { profileId: PROFILE, admin: ADMIN, found: "unavailable" },
      { profileId: PROFILE, admin: ADMIN, found: binding(BOUND, { profile_id: OTHER_PROFILE }) },
      { profileId: PROFILE, admin: null, found: binding(BOUND) },
    ];
    for (const { profileId, admin, found } of cases) {
      const cookies = jar();
      let deletes = 0;
      await endTatvaOpsSession({
        profileId,
        cookieStore: cookies.store,
        admin,
        findBinding: async () => found,
        deleteTokens: async () => {
          deletes += 1;
        },
      });
      assert.deepEqual([...cookies.deleted].sort(), ALL_COOKIES);
      assert.equal(deletes, 0);
    }
  });
});

describe("signOutWithTatvaOps", () => {
  it("ends the member's TatvaOps session before the Supabase session", async () => {
    const steps: string[] = [];
    const result = await signOutWithTatvaOps(
      {
        getUser: async () => {
          steps.push("look up the member");
          return { data: { user: { id: PROFILE } } };
        },
        signOut: async () => {
          steps.push("end the Supabase session");
          return { error: null };
        },
      },
      async ({ profileId }) => {
        steps.push(`end the TatvaOps session of ${profileId}`);
      },
    );
    assert.deepEqual(steps, [
      "look up the member",
      `end the TatvaOps session of ${PROFILE}`,
      "end the Supabase session",
    ]);
    assert.deepEqual(result, { error: null });
  });

  it("clears the cookies and the member's token row even when Supabase sign-out fails", async () => {
    const cookies = jar();
    const removed: unknown[][] = [];
    const result = await signOutWithTatvaOps(
      {
        getUser: async () => ({ data: { user: { id: PROFILE } } }),
        signOut: async () => ({ error: { message: "Supabase Auth did not answer." } }),
      },
      (options) =>
        endTatvaOpsSession({
          ...options,
          cookieStore: cookies.store,
          admin: ADMIN,
          findBinding: async (_admin, profileId) => binding(BOUND, { profile_id: profileId }),
          deleteTokens: async (_admin, issuer, pmUserId) => {
            removed.push([issuer, pmUserId]);
          },
        }),
    );
    assert.equal(result.error?.message, "Supabase Auth did not answer.");
    assert.deepEqual([...cookies.deleted].sort(), ALL_COOKIES);
    assert.deepEqual(removed, [[ISSUER, BOUND]]);
  });

  it("still clears the cookies and signs out when the member cannot be looked up", async (t) => {
    const ended: Array<string | null | undefined> = [];
    let signOuts = 0;
    const { result, lines } = await warnings(t, () =>
      signOutWithTatvaOps(
        {
          getUser: async () => {
            throw new Error("Supabase Auth did not answer.");
          },
          signOut: async () => {
            signOuts += 1;
            return { error: null };
          },
        },
        async ({ profileId }) => {
          ended.push(profileId);
        },
      ),
    );
    assert.deepEqual(ended, [null]);
    assert.equal(signOuts, 1);
    assert.deepEqual(result, { error: null });
    assert.equal(parsed(lines[0]).event, "auth.sign_out_cleanup_failed");
    assert.equal(parsed(lines[0]).step, "get_user");
  });

  it("still signs out when the TatvaOps cleanup throws", async (t) => {
    let signOuts = 0;
    const { lines } = await warnings(t, () =>
      signOutWithTatvaOps(
        {
          getUser: async () => ({ data: { user: { id: PROFILE } } }),
          signOut: async () => {
            signOuts += 1;
            return { error: null };
          },
        },
        async () => {
          throw new Error("The cookie jar is gone.");
        },
      ),
    );
    assert.equal(signOuts, 1);
    assert.equal(parsed(lines[0]).event, "auth.sign_out_cleanup_failed");
    assert.equal(parsed(lines[0]).step, "end_tatva_ops");
  });
});

describe("TatvaOps cookies at a new sign-in", () => {
  it("replaces each cleared cookie this sign-in has a value for, and leaves the rest cleared", () => {
    // WhatsApp sign-in clears all four first, then sets the new member's. This
    // sign-in has no refresh token, so the last member's must stay cleared.
    const response = NextResponse.json({ ok: true });
    clearTatvaOpsSessionCookies(response);
    attachTatvaOpsSessionCookies(response, { accessToken: LIVE_TOKEN, refreshToken: null, userId: BOUND, issuer: ISSUER });

    assert.deepEqual(response.cookies.getAll().map((entry) => entry.name).sort(), ALL_COOKIES);
    for (const [name, value] of [
      [TATVA_OPS_ACCESS_COOKIE, LIVE_TOKEN],
      [TATVA_OPS_USER_COOKIE, BOUND],
      [TATVA_OPS_ISSUER_COOKIE, ISSUER],
    ] as const) {
      assert.equal(response.cookies.get(name)?.value, value, name);
      assert.ok((response.cookies.get(name)?.maxAge ?? 0) > 0, name);
    }
    assert.equal(response.cookies.get(TATVA_OPS_REFRESH_COOKIE)?.value, "");
    assert.equal(response.cookies.get(TATVA_OPS_REFRESH_COOKIE)?.maxAge, 0);
  });
});
