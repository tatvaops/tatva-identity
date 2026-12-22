import assert from "node:assert/strict";
import { test } from "node:test";
import { cachedThenLive, failedRead, homePostsPageSize, HOME_POSTS_SHOWN } from "./home-retry";

type R = { data: string[]; meta: { error: string | null }; total?: number };
const ok = (data: string[], total?: number): R => ({ data, meta: { error: null }, total });
const bad = (): R => ({ data: [], meta: { error: "failed" } });

test("failedRead is true only for an error with no rows", () => {
  assert.equal(failedRead(bad()), true);
  assert.equal(failedRead(ok([])), false);
  assert.equal(failedRead({ data: ["a"], meta: { error: "partial" } }), false);
  assert.equal(failedRead({ data: [], meta: {} }), false);
});

test("a good cached read is used and the live query is not called", async () => {
  let liveCalls = 0;
  const result = await cachedThenLive(
    async () => ok(["a"], 1),
    async () => {
      liveCalls += 1;
      return ok(["b"]);
    },
    bad(),
  );
  assert.deepEqual(result.data, ["a"]);
  assert.equal(liveCalls, 0);
});

test("an honestly empty cached read is not retried", async () => {
  let liveCalls = 0;
  const result = await cachedThenLive(
    async () => ok([], 0),
    async () => {
      liveCalls += 1;
      return ok(["b"]);
    },
    bad(),
  );
  assert.deepEqual(result.data, []);
  assert.equal(result.total, 0);
  assert.equal(liveCalls, 0);
});

test("a cached failure gets one live attempt", async () => {
  let liveCalls = 0;
  const result = await cachedThenLive(
    async () => bad(),
    async () => {
      liveCalls += 1;
      return ok(["live"], 46);
    },
    bad(),
  );
  assert.deepEqual(result.data, ["live"]);
  assert.equal(result.total, 46);
  assert.equal(liveCalls, 1);
});

test("a cache that throws falls through to the live query", async () => {
  const result = await cachedThenLive(
    async () => {
      throw new Error("cache down");
    },
    async () => ok(["live"]),
    bad(),
  );
  assert.deepEqual(result.data, ["live"]);
});

test("when both reads fail the result is a failure, never a throw", async () => {
  const failedLive = await cachedThenLive(async () => bad(), async () => bad(), bad());
  assert.equal(failedRead(failedLive), true);
  const thrownLive = await cachedThenLive(
    async () => bad(),
    async () => {
      throw new Error("db down");
    },
    bad(),
  );
  assert.equal(failedRead(thrownLive), true);
});

test("signed-in viewers read extra posts so filtering does not leave the shelf short", () => {
  assert.equal(homePostsPageSize(null), HOME_POSTS_SHOWN);
  assert.equal(homePostsPageSize(undefined), HOME_POSTS_SHOWN);
  assert.equal(homePostsPageSize(""), HOME_POSTS_SHOWN);
  assert.ok(homePostsPageSize("viewer-1") > HOME_POSTS_SHOWN);
});
