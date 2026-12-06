import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  breakerOpen,
  createResilientFetch,
  isNetworkFailure,
  resetBreaker,
  SupabaseUnavailableError,
} from "@/lib/supabase/resilient-fetch";

afterEach(() => resetBreaker());

function dnsFailure() {
  const error = new TypeError("fetch failed") as TypeError & { cause?: { code: string } };
  error.cause = { code: "ENOTFOUND" };
  return error;
}

describe("isNetworkFailure", () => {
  it("recognises DNS, connection and timeout failures", () => {
    assert.equal(isNetworkFailure(dnsFailure()), true);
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
    const response = await fetcher("https://example.supabase.co/rest/v1/x");
    assert.equal(response.status, 503);
    assert.equal(breakerOpen(), false);
  });

  it("trips after a network failure, then fails fast without calling the network", async () => {
    let calls = 0;
    const fetcher = createResilientFetch({
      baseFetch: async () => {
        calls += 1;
        throw dnsFailure();
      },
    });
    await assert.rejects(fetcher("https://example.supabase.co/rest/v1/x"));
    assert.equal(breakerOpen(), true);
    await assert.rejects(fetcher("https://example.supabase.co/rest/v1/y"), SupabaseUnavailableError);
    assert.equal(calls, 1);
  });

  it("times out slow requests and trips", async () => {
    const fetcher = createResilientFetch({
      timeoutMs: 30,
      baseFetch: (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    });
    const started = Date.now();
    await assert.rejects(fetcher("https://example.supabase.co/rest/v1/slow"));
    assert.ok(Date.now() - started < 1000);
    assert.equal(breakerOpen(), true);
  });

  it("does not trip when the caller aborts", async () => {
    const controller = new AbortController();
    const fetcher = createResilientFetch({
      baseFetch: (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
        }),
    });
    const pending = fetcher("https://example.supabase.co/rest/v1/x", { signal: controller.signal });
    controller.abort();
    await assert.rejects(pending);
    assert.equal(breakerOpen(), false);
  });
});
