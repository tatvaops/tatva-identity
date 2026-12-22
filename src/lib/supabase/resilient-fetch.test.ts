import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  breakerOpen,
  createResilientFetch,
  isNetworkFailure,
  recordNetworkFailure,
  resetBreaker,
  SupabaseUnavailableError,
} from "@/lib/supabase/resilient-fetch";

afterEach(() => resetBreaker());

const URL_ROWS = "https://example.supabase.co/rest/v1/rows";

function networkError(code: string) {
  return Object.assign(new TypeError("fetch failed"), { cause: { code } });
}

/** A fetch that fails with each listed code in turn, then answers. Records the methods it was called with. */
function scripted(codes: string[]) {
  const calls: string[] = [];
  const baseFetch: typeof fetch = async (_input, init) => {
    calls.push(init?.method ?? "GET");
    const code = codes.shift();
    if (code) throw networkError(code);
    return new Response("[]", { status: 200 });
  };
  return { calls, fetcher: createResilientFetch({ baseFetch }) };
}

/** A fetch that never answers, so only the time limit or the caller ends it. */
const silent: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  });

describe("isNetworkFailure", () => {
  it("recognises DNS, connection and timeout failures", () => {
    assert.equal(isNetworkFailure(networkError("ENOTFOUND")), true);
    assert.equal(isNetworkFailure(Object.assign(new Error("x"), { code: "ECONNREFUSED" })), true);
    assert.equal(isNetworkFailure(Object.assign(new Error("x"), { name: "TimeoutError" })), true);
  });

  it("does not treat ordinary errors as outages", () => {
    assert.equal(isNetworkFailure(new Error("permission denied for table x")), false);
    assert.equal(isNetworkFailure(null), false);
  });
});

describe("createResilientFetch", () => {
  it("passes successful responses through, including HTTP errors, without tripping", async () => {
    const fetcher = createResilientFetch({ baseFetch: async () => new Response("no", { status: 503 }) });
    for (let i = 0; i < 5; i += 1) assert.equal((await fetcher(URL_ROWS)).status, 503);
    assert.equal(breakerOpen(), false);
  });

  it("does not mistake one failure for an outage: the next call goes through", async () => {
    const { calls, fetcher } = scripted(["ENOTFOUND"]);
    await assert.rejects(fetcher(URL_ROWS));
    assert.equal(breakerOpen(), false);
    assert.equal((await fetcher(URL_ROWS)).status, 200);
    assert.equal(calls.length, 2);
  });

  it("opens after three failures in a row, then fails fast without calling the network", async () => {
    const { calls, fetcher } = scripted(["ENOTFOUND", "ENOTFOUND", "ENOTFOUND"]);
    for (let i = 0; i < 3; i += 1) await assert.rejects(fetcher(URL_ROWS), TypeError);
    assert.equal(breakerOpen(), true);
    await assert.rejects(fetcher(URL_ROWS), SupabaseUnavailableError);
    assert.equal(calls.length, 3);
  });

  it("starts counting again after any answer", async () => {
    const { fetcher } = scripted(["ENOTFOUND", "ENOTFOUND", "", "ENOTFOUND", "ENOTFOUND"]);
    await assert.rejects(fetcher(URL_ROWS));
    await assert.rejects(fetcher(URL_ROWS));
    assert.equal((await fetcher(URL_ROWS)).status, 200);
    await assert.rejects(fetcher(URL_ROWS));
    await assert.rejects(fetcher(URL_ROWS));
    assert.equal(breakerOpen(), false);
  });

  it("lets calls through after the cool-down, and one more failure opens it again", () => {
    for (const at of [0, 1, 2]) recordNetworkFailure(at);
    assert.equal(breakerOpen(10_001), true);
    assert.equal(breakerOpen(10_002), false);
    recordNetworkFailure(10_003);
    assert.equal(breakerOpen(10_004), true);
  });

  it("calls refused while it is open do not keep it open", async () => {
    const started = Date.now();
    for (let i = 0; i < 3; i += 1) recordNetworkFailure(started);
    const { fetcher } = scripted([]);
    await assert.rejects(fetcher(URL_ROWS), SupabaseUnavailableError);
    assert.equal(breakerOpen(started + 10_000), false);
  });

  it("sends a read once more when its connection was dropped, and the caller never notices", async () => {
    const { calls, fetcher } = scripted(["UND_ERR_SOCKET"]);
    assert.equal((await fetcher(URL_ROWS)).status, 200);
    assert.deepEqual(calls, ["GET", "GET"]);
  });

  it("recovers a whole page of reads whose idle connections were all closed", async () => {
    const { fetcher } = scripted(Array.from({ length: 10 }, () => "ECONNRESET"));
    const answers = await Promise.all(Array.from({ length: 10 }, () => fetcher(URL_ROWS)));
    assert.deepEqual(new Set(answers.map((answer) => answer.status)), new Set([200]));
    assert.equal(breakerOpen(), false);
  });

  it("tries a dropped read twice, not forever", async () => {
    const { calls, fetcher } = scripted(["ECONNRESET", "ECONNRESET", "ECONNRESET"]);
    await assert.rejects(fetcher(URL_ROWS), TypeError);
    assert.equal(calls.length, 2);
  });

  it("never repeats a write", async () => {
    for (const method of ["POST", "PATCH", "DELETE"]) {
      const { calls, fetcher } = scripted(["ECONNRESET"]);
      await assert.rejects(fetcher(URL_ROWS, { method }), TypeError);
      assert.deepEqual(calls, [method]);
    }
  });

  it("times out slow requests, does not repeat them, and opens after three", async () => {
    let calls = 0;
    const fetcher = createResilientFetch({
      timeoutMs: 30,
      baseFetch: (input, init) => {
        calls += 1;
        return silent(input, init);
      },
    });
    const started = Date.now();
    await assert.rejects(fetcher(URL_ROWS));
    assert.equal(calls, 1);
    assert.equal(breakerOpen(), false);
    await assert.rejects(fetcher(URL_ROWS));
    await assert.rejects(fetcher(URL_ROWS));
    assert.equal(breakerOpen(), true);
    assert.ok(Date.now() - started < 2000);
  });

  it("does not count a request its caller aborted", async () => {
    const fetcher = createResilientFetch({ baseFetch: silent });
    for (let i = 0; i < 4; i += 1) {
      const controller = new AbortController();
      const pending = fetcher(URL_ROWS, { signal: controller.signal });
      controller.abort();
      await assert.rejects(pending);
    }
    assert.equal(breakerOpen(), false);
  });
});
