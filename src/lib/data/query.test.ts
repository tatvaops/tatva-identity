import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hardDirectoryError,
  hasMorePages,
  isUuidSyntax,
  MAX_PAGE,
  MAX_PAGE_SIZE,
  pageRange,
  parsePageParam,
} from "@/lib/data/query";

describe("pagination helpers", () => {
  it("turns a page into an inclusive row range", () => {
    assert.deepEqual(pageRange({ page: 3, pageSize: 24 }), { from: 48, to: 71, page: 3, pageSize: 24 });
    assert.deepEqual(pageRange({}, 48), { from: 0, to: 47, page: 1, pageSize: 48 });
    assert.equal(pageRange({}), null);
  });

  it("clamps sizes and pages a caller could abuse", () => {
    assert.equal(pageRange({ pageSize: 10_000 })?.pageSize, MAX_PAGE_SIZE);
    assert.equal(pageRange({ page: -4, pageSize: 10 })?.page, 1);
    assert.equal(pageRange({ page: Number.NaN, pageSize: 10 })?.page, 1);
    assert.equal(pageRange({ page: 1e9, pageSize: 10 })?.page, MAX_PAGE);
  });

  it("reads ?page= defensively", () => {
    assert.equal(parsePageParam(undefined), 1);
    assert.equal(parsePageParam("2"), 2);
    assert.equal(parsePageParam(["3", "9"]), 3);
    assert.equal(parsePageParam("0"), 1);
    assert.equal(parsePageParam("-2"), 1);
    assert.equal(parsePageParam("2abc"), 1);
    assert.equal(parsePageParam("999999"), MAX_PAGE);
  });

  it("offers Next only when more rows exist", () => {
    assert.equal(hasMorePages({ page: 1, pageSize: 24, total: 60, received: 24 }), true);
    assert.equal(hasMorePages({ page: 3, pageSize: 24, total: 60, received: 12 }), false);
    assert.equal(hasMorePages({ page: 2, pageSize: 24, total: 48, received: 24 }), false);
    // Without a count, a full page suggests there may be more.
    assert.equal(hasMorePages({ page: 1, pageSize: 24, received: 24 }), true);
    assert.equal(hasMorePages({ page: 1, pageSize: 24, received: 3 }), false);
  });
});

describe("isUuidSyntax", () => {
  it("accepts anything Postgres accepts for a uuid column and nothing else", () => {
    assert.equal(isUuidSyntax("c0000000-0000-4000-8000-000000000005"), true);
    assert.equal(isUuidSyntax("00000000-0000-0000-0000-000000000001"), true);
    assert.equal(isUuidSyntax("tower-b-diary"), false);
    assert.equal(isUuidSyntax("c0000000-0000-4000-8000-00000000000"), false);
    assert.equal(isUuidSyntax("c0000000-0000-4000-8000-000000000005,x"), false);
    assert.equal(isUuidSyntax(undefined), false);
  });
});

describe("hardDirectoryError", () => {
  it("suppresses banners when rows rendered or there is no fetch error", () => {
    assert.equal(hardDirectoryError({ configured: true, error: "down" }, 3), null);
    assert.equal(hardDirectoryError({ configured: true, error: null }, 0), null);
    assert.equal(hardDirectoryError({ configured: false, error: "down" }, 0), null);
  });

  it("surfaces one honest failure when configured and empty", () => {
    assert.equal(hardDirectoryError({ configured: true, error: "down" }, 0), "down");
  });
});
