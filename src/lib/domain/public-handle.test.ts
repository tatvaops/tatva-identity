import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasChosenHandle, PUBLIC_HANDLE_FALLBACK, publicHandle, publicHandleLabel } from "@/lib/domain/public-handle";

describe("publicHandleLabel", () => {
  it("prints a chosen handle with one @", () => {
    assert.equal(publicHandleLabel("ananya-rao"), "@ananya-rao");
    assert.equal(publicHandleLabel("@ananya-rao"), "@ananya-rao");
    assert.equal(publicHandleLabel("  @@Ananya-Rao "), "@ananya-rao");
  });

  it("never prints a generated signup handle", () => {
    assert.equal(publicHandleLabel("u-1111aaaa2222"), null);
    assert.equal(publicHandleLabel("@u-2222bbbb3333"), null);
    assert.equal(publicHandleLabel("U-3333CCCC4444"), null);
  });

  it("gives null for nothing", () => {
    assert.equal(publicHandleLabel(""), null);
    assert.equal(publicHandleLabel("   "), null);
    assert.equal(publicHandleLabel("@"), null);
    assert.equal(publicHandleLabel(null), null);
    assert.equal(publicHandleLabel(undefined), null);
  });
});

describe("publicHandle and hasChosenHandle", () => {
  it("returns the bare handle for links and null for generated ones", () => {
    assert.equal(publicHandle("@ananya-rao"), "ananya-rao");
    assert.equal(publicHandle("u-1111aaaa2222"), null);
    assert.equal(hasChosenHandle("ananya-rao"), true);
    assert.equal(hasChosenHandle("u-1111aaaa2222"), false);
    assert.equal(hasChosenHandle(null), false);
  });

  it("offers neutral wording for the fallback", () => {
    assert.equal(PUBLIC_HANDLE_FALLBACK, "your public passport");
  });
});
