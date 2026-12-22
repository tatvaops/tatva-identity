import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { brandSectionFailures, itemReadState } from "./brand-sections";

const ok = { meta: { configured: true, error: null } };
const failed = { meta: { configured: true, error: "Couldn't load" } };
const unconfigured = { meta: { configured: false, error: null } };

describe("brandSectionFailures", () => {
  it("is empty when every read completed", () => {
    assert.deepEqual(brandSectionFailures({ projects: ok, products: ok, uses: ok }), {});
  });

  it("names only the reads that failed", () => {
    assert.deepEqual(brandSectionFailures({ projects: failed, products: ok, people: failed }), { projects: true, people: true });
  });

  it("treats a read with no data source as failed, not as empty", () => {
    assert.deepEqual(brandSectionFailures({ strengths: unconfigured }), { strengths: true });
  });
});

describe("itemReadState", () => {
  it("is a 404 only for a completed read that found nothing", () => {
    assert.equal(itemReadState({ data: null, ...ok }), "missing");
    assert.equal(itemReadState({ data: { id: "p1" }, ...ok }), "ready");
  });

  it("never reports a failed read as missing", () => {
    assert.equal(itemReadState({ data: null, ...failed }), "failed");
    assert.equal(itemReadState({ data: null, ...unconfigured }), "failed");
  });
});
