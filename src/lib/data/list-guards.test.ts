import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DirectoryReadError,
  firstParam,
  isPastEndError,
  pastEndTotal,
  recoverFailedRead,
  sanitizeFilter,
  throwOnFailedRead,
} from "@/lib/data/list-guards";

describe("firstParam", () => {
  it("returns trimmed text and drops empty values", () => {
    assert.equal(firstParam("  Pune "), "Pune");
    assert.equal(firstParam("   "), undefined);
    assert.equal(firstParam(undefined), undefined);
    assert.equal(firstParam(null), undefined);
  });

  it("takes the first value of a repeated parameter instead of throwing", () => {
    assert.equal(firstParam(["a", "b"]), "a");
    assert.equal(firstParam([]), undefined);
    assert.equal(firstParam([7, "b"]), undefined);
  });

  it("ignores values that are not text and caps the length", () => {
    assert.equal(firstParam(12), undefined);
    assert.equal(firstParam({ q: "x" }), undefined);
    assert.equal(firstParam("x".repeat(200))?.length, 80);
    assert.equal(firstParam("abcdef", 3), "abc");
  });
});

describe("sanitizeFilter", () => {
  it("removes PostgREST grammar and wildcard characters", () => {
    assert.equal(sanitizeFilter("name.ilike.%x%,(a)"), "name ilike x a");
    assert.equal(sanitizeFilter(`O'Brien "tiles" 100%_`), "O Brien tiles 100");
  });

  it("never throws on a repeated parameter or a non-string", () => {
    assert.equal(sanitizeFilter(["a", "b"]), "a");
    assert.equal(sanitizeFilter(42), "");
    assert.equal(sanitizeFilter(undefined), "");
  });

  it("caps at 80 characters so equivalent long queries share one cache entry", () => {
    const long = "a".repeat(300);
    assert.equal(sanitizeFilter(long).length, 80);
    assert.equal(sanitizeFilter(long), sanitizeFilter(`${long}zzz`));
  });
});

describe("past-the-end answers", () => {
  const error = {
    code: "PGRST103",
    message: "Requested range not satisfiable",
    details: "An offset of 600 was requested, but there are only 46 rows.",
  };

  it("recognises PGRST103 only", () => {
    assert.equal(isPastEndError(error), true);
    assert.equal(isPastEndError({ code: "42703" }), false);
    assert.equal(isPastEndError({ message: "fetch failed" }), false);
    assert.equal(isPastEndError(null), false);
    assert.equal(isPastEndError("PGRST103"), false);
  });

  it("reads the real total from the details", () => {
    assert.equal(pastEndTotal(error), 46);
    assert.equal(pastEndTotal({ code: "PGRST103", details: "but there are only 1 row." }), 1);
    assert.equal(pastEndTotal({ code: "PGRST103", details: "but there are only 0 rows." }), 0);
  });

  it("gives no total when the wording is unknown or the error is another one", () => {
    assert.equal(pastEndTotal({ code: "PGRST103", details: "out of range" }), undefined);
    assert.equal(pastEndTotal({ code: "PGRST103" }), undefined);
    assert.equal(pastEndTotal({ code: "42P01", details: "there are only 46 rows." }), undefined);
  });
});

describe("failed reads are not cached", () => {
  type Result = { data: number[]; meta: { error: string | null } };
  const failed = (): Result => ({ data: [], meta: { error: "Could not load" } });

  /** Stores resolved values only, like next/cache unstable_cache. */
  function memo<T>(load: () => Promise<T>) {
    let stored: { value: T } | null = null;
    return async () => {
      if (stored) return stored.value;
      const value = await load();
      stored = { value };
      return value;
    };
  }

  it("retries after a failure and stores the first success", async () => {
    let calls = 0;
    const loader = async (): Promise<Result> => {
      calls += 1;
      return calls === 1 ? failed() : { data: [calls], meta: { error: null } };
    };
    const cached = memo(throwOnFailedRead(loader));
    const first = await recoverFailedRead(cached(), failed);
    assert.equal(first.meta.error, "Could not load");
    const second = await recoverFailedRead(cached(), failed);
    assert.deepEqual(second, { data: [2], meta: { error: null } });
    const third = await recoverFailedRead(cached(), failed);
    assert.deepEqual(third.data, [2]);
    assert.equal(calls, 2);
  });

  it("throws DirectoryReadError for a failed result and passes a good one through", async () => {
    await assert.rejects(throwOnFailedRead(async () => failed())(), DirectoryReadError);
    assert.deepEqual(await throwOnFailedRead(async () => ({ data: [1], meta: { error: null } }))(), {
      data: [1],
      meta: { error: null },
    });
  });

  it("does not swallow unrelated errors", async () => {
    await assert.rejects(recoverFailedRead(Promise.reject(new Error("boom")), failed), /boom/);
  });
});
