import { errorFields, logEvent } from "@/lib/observability/log";

/**
 * Small key-value store for OTP state and rate limits.
 *
 * Uses Redis when REDIS_URL is set and falls back to a per-process memory map
 * when it is not, or when Redis is unreachable: a Redis outage must degrade
 * rate limiting to "per instance", never take sign-in down with a 500.
 */

/** The Redis operations this module needs (lets tests inject a fake). */
export type KvClient = {
  get(key: string): Promise<string | null>;
  setWithTtl(key: string, value: string, ttlMs: number): Promise<void>;
  /** Number of keys removed. */
  del(key: string): Promise<number>;
  /** Atomic increment that guarantees the key carries a TTL. */
  incrWithTtl(key: string, ttlMs: number): Promise<number>;
};

type MemoryEntry = { value: string; expiresAt: number };
type KvOp = "get" | "set" | "del" | "incr";

/**
 * INCR and set the expiry in one atomic step. Also repairs a key that somehow
 * lost its TTL (PTTL -1), so a counter can never become permanent.
 */
export const INCR_WITH_TTL_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 or redis.call('PTTL', KEYS[1]) < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
return count
`;

export function createKvStore(getClient: () => Promise<KvClient | null>) {
  const memory = new Map<string, MemoryEntry>();
  const reported = new Set<KvOp>();

  function prune(now: number) {
    for (const [key, entry] of memory) {
      if (entry.expiresAt <= now) memory.delete(key);
    }
  }

  function unavailable(op: KvOp, error: unknown) {
    // One warning per operation type per outage; never log the key (it can hold a phone number).
    if (reported.has(op)) return;
    reported.add(op);
    logEvent("warn", "kv.redis_unavailable", { op, fallback: "memory", ...errorFields(error) });
  }

  function recovered(op: KvOp) {
    reported.delete(op);
  }

  async function withRedis<T>(op: KvOp, run: (client: KvClient) => Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> {
    let client: KvClient | null;
    try {
      client = await getClient();
    } catch (error) {
      unavailable(op, error);
      return { ok: false };
    }
    if (!client) return { ok: false };
    try {
      const value = await run(client);
      recovered(op);
      return { ok: true, value };
    } catch (error) {
      unavailable(op, error);
      return { ok: false };
    }
  }

  async function get(key: string): Promise<string | null> {
    const remote = await withRedis("get", (client) => client.get(key));
    if (remote.ok) return remote.value;
    const now = Date.now();
    prune(now);
    const entry = memory.get(key);
    if (!entry || entry.expiresAt <= now) return null;
    return entry.value;
  }

  async function set(key: string, value: string, ttlMs: number): Promise<void> {
    const remote = await withRedis("set", (client) => client.setWithTtl(key, value, ttlMs));
    if (remote.ok) return;
    memory.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  /** Returns true only for the caller that actually removed the key (atomic on Redis). */
  async function del(key: string): Promise<boolean> {
    const remote = await withRedis("del", (client) => client.del(key));
    if (remote.ok) return remote.value > 0;
    const entry = memory.get(key);
    memory.delete(key);
    return Boolean(entry && entry.expiresAt > Date.now());
  }

  async function incr(key: string, ttlMs: number): Promise<number> {
    const remote = await withRedis("incr", (client) => client.incrWithTtl(key, ttlMs));
    if (remote.ok && Number.isFinite(remote.value)) return remote.value;
    const now = Date.now();
    prune(now);
    const current = memory.get(key);
    if (!current || current.expiresAt <= now) {
      memory.set(key, { value: "1", expiresAt: now + ttlMs });
      return 1;
    }
    const next = Number(current.value) + 1;
    memory.set(key, { value: String(next), expiresAt: current.expiresAt });
    return next;
  }

  return { get, set, del, incr };
}

async function ioredisClient(url: string): Promise<import("ioredis").default> {
  const g = globalThis as typeof globalThis & { __tatvaRedis?: import("ioredis").default };
  if (g.__tatvaRedis) return g.__tatvaRedis;
  const Redis = (await import("ioredis")).default;
  const client = new Redis(url, {
    maxRetriesPerRequest: 1,
    enableReadyCheck: false,
    lazyConnect: true,
    // Bound every call so an unreachable Redis falls back quickly instead of hanging sign-in.
    connectTimeout: 2_000,
    commandTimeout: 1_500,
  });
  // Without a listener ioredis prints "Unhandled error event" on every reconnect attempt.
  // Command failures are reported by the store above.
  client.on("error", () => undefined);
  g.__tatvaRedis = client;
  return client;
}

async function redis(): Promise<KvClient | null> {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;
  const client = await ioredisClient(url);
  return {
    get: (key) => client.get(key),
    setWithTtl: async (key, value, ttlMs) => {
      await client.psetex(key, ttlMs, value);
    },
    del: (key) => client.del(key),
    incrWithTtl: async (key, ttlMs) =>
      Number(await client.eval(INCR_WITH_TTL_SCRIPT, 1, key, Math.max(1, Math.ceil(ttlMs)))),
  };
}

const store = createKvStore(redis);

export const kvGet = store.get;
export const kvSet = store.set;
export const kvDel = store.del;
export const kvIncr = store.incr;
