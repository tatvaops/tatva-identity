import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { createKvStore, INCR_WITH_TTL_SCRIPT, type KvClient } from "./kv";

function failingClient(): KvClient {
  const down = () => Promise.reject(new Error("connect ECONNREFUSED 127.0.0.1:6379"));
  return { get: down, setWithTtl: down, del: down, incrWithTtl: down };
}

function captureWarnings() {
  const lines: string[] = [];
  const spy = mock.method(console, "warn", (line: string) => {
    lines.push(line);
  });
  return { lines, restore: () => spy.mock.restore() };
}

describe("createKvStore with Redis down", () => {
  it("never throws and falls back to memory for get / set / del / incr", async () => {
    const warnings = captureWarnings();
    try {
      const kv = createKvStore(async () => failingClient());
      assert.equal(await kv.get("missing"), null);
      await kv.set("otp:local:x", "hash", 60_000);
      assert.equal(await kv.get("otp:local:x"), "hash");
      assert.equal(await kv.incr("tries", 60_000), 1);
      assert.equal(await kv.incr("tries", 60_000), 2);
      assert.equal(await kv.del("otp:local:x"), true);
      assert.equal(await kv.del("otp:local:x"), false);
      assert.equal(await kv.get("otp:local:x"), null);
    } finally {
      warnings.restore();
    }
  });

  it("logs kv.redis_unavailable once per operation type, without the key", async () => {
    const warnings = captureWarnings();
    try {
      const kv = createKvStore(async () => failingClient());
      await kv.get("otp:local:9876543210");
      await kv.get("otp:local:9876543210");
      await kv.incr("otp:send:phone:9876543210", 1_000);
      await kv.incr("otp:send:phone:9876543210", 1_000);
      assert.equal(warnings.lines.length, 2);
      const events = warnings.lines.map((line) => JSON.parse(line) as { event: string; op: string });
      assert.deepEqual(
        events.map((event) => [event.event, event.op]),
        [
          ["kv.redis_unavailable", "get"],
          ["kv.redis_unavailable", "incr"],
        ],
      );
      assert.equal(warnings.lines.join("").includes("9876543210"), false);
    } finally {
      warnings.restore();
    }
  });

  it("treats a client factory that throws like an outage", async () => {
    const warnings = captureWarnings();
    try {
      const kv = createKvStore(async () => {
        throw new Error("module load failed");
      });
      assert.equal(await kv.incr("k", 1_000), 1);
    } finally {
      warnings.restore();
    }
  });
});

describe("createKvStore with Redis up", () => {
  it("uses the client and its atomic increment", async () => {
    const calls: string[] = [];
    const client: KvClient = {
      get: async (key) => {
        calls.push(`get:${key}`);
        return "remote";
      },
      setWithTtl: async (key, _value, ttlMs) => {
        calls.push(`set:${key}:${ttlMs}`);
      },
      del: async (key) => {
        calls.push(`del:${key}`);
        return 1;
      },
      incrWithTtl: async (key, ttlMs) => {
        calls.push(`incr:${key}:${ttlMs}`);
        return 7;
      },
    };
    const kv = createKvStore(async () => client);
    assert.equal(await kv.get("a"), "remote");
    await kv.set("a", "v", 500);
    assert.equal(await kv.del("a"), true);
    assert.equal(await kv.incr("a", 500), 7);
    assert.deepEqual(calls, ["get:a", "set:a:500", "del:a", "incr:a:500"]);
  });

  it("reports false from del when Redis removed nothing", async () => {
    const client: KvClient = { ...failingClient(), del: async () => 0 };
    const kv = createKvStore(async () => client);
    assert.equal(await kv.del("gone"), false);
  });

  it("uses in-memory storage when no Redis is configured", async () => {
    const kv = createKvStore(async () => null);
    await kv.set("a", "1", 60_000);
    assert.equal(await kv.get("a"), "1");
  });
});

describe("INCR_WITH_TTL_SCRIPT", () => {
  it("increments and always ensures an expiry in the same script", () => {
    assert.match(INCR_WITH_TTL_SCRIPT, /INCR/);
    assert.match(INCR_WITH_TTL_SCRIPT, /PTTL/);
    assert.match(INCR_WITH_TTL_SCRIPT, /PEXPIRE/);
  });
});
