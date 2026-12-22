import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { collectKept, readWithRetry } from "./paging";

describe("readWithRetry", () => {
  it("returns the first successful read without a second call", async () => {
    let calls = 0;
    const rows = await readWithRetry(async () => {
      calls += 1;
      return [1];
    });
    assert.deepEqual(rows, [1]);
    assert.equal(calls, 1);
  });

  it("retries once after a failed read or a throw", async () => {
    let calls = 0;
    const rows = await readWithRetry<number>(async () => {
      calls += 1;
      if (calls === 1) throw new Error("timeout");
      return [];
    });
    assert.deepEqual(rows, []);
    assert.equal(calls, 2);
  });

  it("gives up with null after two failures", async () => {
    let calls = 0;
    const rows = await readWithRetry<number>(async () => {
      calls += 1;
      return null;
    });
    assert.equal(rows, null);
    assert.equal(calls, 2);
  });
});

describe("collectKept", () => {
  const table = (size: number) => Array.from({ length: size }, (_, index) => index);
  const reader = (all: number[], log: [number, number][] = []) => async (from: number, to: number) => {
    log.push([from, to]);
    return all.slice(from, to + 1);
  };

  it("stops at a short page", async () => {
    const log: [number, number][] = [];
    const rows = await collectKept({ readPage: reader(table(5), log), keep: () => true, want: 500, pageSize: 10, maxPages: 5 });
    assert.deepEqual(rows, table(5));
    assert.deepEqual(log, [[0, 9]]);
  });

  it("keeps paging past dropped rows until enough are kept", async () => {
    // The newest 20 rows are demonstration rows; real rows start at 20.
    const log: [number, number][] = [];
    const rows = await collectKept({
      readPage: reader(table(45), log),
      keep: (row) => row >= 20,
      want: 15,
      pageSize: 10,
      maxPages: 10,
    });
    assert.deepEqual(rows, table(45).slice(20, 40));
    assert.deepEqual(log, [[0, 9], [10, 19], [20, 29], [30, 39]]);
  });

  it("is bounded by maxPages", async () => {
    const log: [number, number][] = [];
    const rows = await collectKept({ readPage: reader(table(100), log), keep: () => false, want: 1, pageSize: 10, maxPages: 3 });
    assert.deepEqual(rows, []);
    assert.equal(log.length, 3);
  });

  it("returns null when a page fails twice, and recovers when it fails once", async () => {
    assert.equal(await collectKept({ readPage: async () => null, keep: () => true, want: 1, pageSize: 10, maxPages: 3 }), null);
    let calls = 0;
    const rows = await collectKept<number>({
      readPage: async () => (++calls === 1 ? null : [7]),
      keep: () => true,
      want: 1,
      pageSize: 10,
      maxPages: 3,
    });
    assert.deepEqual(rows, [7]);
  });
});
