import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hasChosenHandle,
  PUBLIC_HANDLE_FALLBACK,
  personHandleLabel,
  publicHandle,
  publicHandleLabel,
} from "@/lib/domain/public-handle";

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

describe("personHandleLabel", () => {
  const LIVE_ID = "3f1c2a7e-5b7d-4c1e-9f55-0a1b2c3d4e5f";

  it("never prints a demonstration record's seeded handle", () => {
    assert.equal(personHandleLabel("a0000000-0000-4000-8000-000000000011", "seed-aditi"), null);
    assert.equal(personHandleLabel("A0000000-0000-4000-8000-000000000006", "@seed-arjun"), null);
    assert.equal(personHandleLabel("b2100000-0000-4000-8000-00000000001e", "site-lead"), null);
  });

  it("prints a live member's chosen handle, whatever it starts with", () => {
    assert.equal(personHandleLabel(LIVE_ID, "ananya-rao"), "@ananya-rao");
    assert.equal(personHandleLabel(LIVE_ID, "seed-supplies"), "@seed-supplies");
    assert.equal(personHandleLabel(null, "ananya-rao"), "@ananya-rao");
  });

  it("still hides a generated or missing handle on a live record", () => {
    assert.equal(personHandleLabel(LIVE_ID, "u-1111aaaa2222"), null);
    assert.equal(personHandleLabel(LIVE_ID, null), null);
  });

  it("leaves the link handle of a demonstration record alone", () => {
    assert.equal(publicHandle("seed-aditi"), "seed-aditi");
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
