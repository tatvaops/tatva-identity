import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { tableProbeResult } from "@/lib/features/table-ready";

describe("tableProbeResult", () => {
  it("reads a clean probe, and a refused anonymous read, as a table that exists", () => {
    assert.equal(tableProbeResult(null), "ready");
    assert.equal(tableProbeResult(undefined), "ready");
    assert.equal(tableProbeResult({ code: "42501" }), "ready");
  });

  it("reads Postgres and PostgREST 'no such table' as missing", () => {
    assert.equal(tableProbeResult({ code: "42P01" }), "missing");
    assert.equal(tableProbeResult({ code: "PGRST205" }), "missing");
  });

  it("treats anything else as a passing failure that is never cached", () => {
    assert.equal(tableProbeResult({ code: "PGRST301" }), "transient");
    assert.equal(tableProbeResult({ code: "57014" }), "transient");
    assert.equal(tableProbeResult({ code: null }), "transient");
    assert.equal(tableProbeResult({}), "transient");
  });
});
