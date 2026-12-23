import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { completedCheck, credentialState, DEMO_CHECKS_NOTE, isDemoRecordId, noChecksLabel, withoutDemoNote } from "@/lib/domain/demo";

describe("isDemoRecordId", () => {
  it("recognises the fixed ids used by the demo seed", () => {
    for (const id of [
      "a0000000-0000-4000-8000-000000000001",
      "b0000000-0000-4000-8000-000000000008",
      "aa000000-0000-4000-8000-000000000004",
      "F0000000-0000-4000-8000-000000000005",
      // Network seed: three leading hex digits and a hex counter.
      "b2100000-0000-4000-8000-00000000001e",
      "a2100000-0000-4000-8000-000000000001",
      "d2200000-0000-4000-8000-0000000000ff",
      "E2100000-0000-4000-8000-00000000000A",
    ]) {
      assert.equal(isDemoRecordId(id), true, id);
    }
  });

  it("does not mistake live records for demo ones", () => {
    for (let i = 0; i < 2000; i += 1) {
      assert.equal(isDemoRecordId(randomUUID()), false);
    }
    for (const id of [
      "",
      null,
      undefined,
      "a0000000",
      "a0000000-0000-4000-8000-00000000000x",
      "a00000000-0000-4000-8000-00000000001",
      // Four leading digits, or a hex counter too long for the network seed.
      "a2110000-0000-4000-8000-00000000001e",
      "b2100000-0000-4000-8000-00001e000001",
    ]) {
      assert.equal(isDemoRecordId(id), false, String(id));
    }
  });
});

describe("checks on demonstration records", () => {
  const demo = "a0000000-0000-4000-8000-000000000001";
  const networkDemo = "b2100000-0000-4000-8000-00000000001e";

  it("never reports a completed check for a demonstration record", () => {
    assert.equal(completedCheck(demo, true), false);
    assert.equal(completedCheck(networkDemo, true), false);
  });

  it("reports a live record's check only when the stored value is exactly true", () => {
    const live = randomUUID();
    assert.equal(completedCheck(live, true), true);
    for (const value of [false, null, undefined, "true", 1]) assert.equal(completedCheck(live, value), false, String(value));
  });

  it("shows a demonstration credential as self declared, and leaves live states alone", () => {
    const live = randomUUID();
    assert.equal(credentialState(demo, "verified"), "self_declared");
    assert.equal(credentialState(demo, "pending"), "self_declared");
    assert.equal(credentialState(demo, "expired"), "expired");
    for (const state of ["verified", "pending", "expired", "revoked", "self_declared", "not_submitted"] as const) {
      assert.equal(credentialState(live, state), state);
    }
  });

  it("explains the missing checks on a demonstration record and keeps the live wording otherwise", () => {
    assert.equal(noChecksLabel(demo, "Not verified yet"), DEMO_CHECKS_NOTE);
    assert.equal(noChecksLabel(randomUUID(), "Not verified yet"), "Not verified yet");
  });
});

describe("withoutDemoNote", () => {
  const demo = "e0000000-0000-4000-8000-000000000001";

  it("drops the closing label sentence", () => {
    assert.equal(
      withoutDemoNote(demo, "Shipped a quieter hiring flow for campus roles. Demonstration post — not a real update."),
      "Shipped a quieter hiring flow for campus roles.",
    );
    assert.equal(
      withoutDemoNote(demo, "Demonstration villa interiors with courtyard joinery. Labelled sample data."),
      "Demonstration villa interiors with courtyard joinery.",
    );
    assert.equal(withoutDemoNote(demo, "Teak moisture checks logged before polish. Demonstration QC note."), "Teak moisture checks logged before polish.");
    assert.equal(withoutDemoNote(demo, "Demonstration post."), null);
  });

  it("leaves live text and non-closing labels alone", () => {
    assert.equal(withoutDemoNote(randomUUID(), "Slab poured. Demonstration post."), "Slab poured. Demonstration post.");
    assert.equal(withoutDemoNote(demo, "This is a Demonstration project."), "This is a Demonstration project.");
    assert.equal(
      withoutDemoNote(demo, "Demonstration QC note. Photos are sample media, not a live site record."),
      "Demonstration QC note. Photos are sample media, not a live site record.",
    );
    assert.equal(withoutDemoNote(demo, null), null);
  });

  it("drops the opening label sentence of a product-use note", () => {
    assert.equal(withoutDemoNote(demo, "Demonstration use. Kota laid after waterproofing photos."), "Kota laid after waterproofing photos.");
    assert.equal(withoutDemoNote(demo, "Demonstration use."), null);
    assert.equal(withoutDemoNote(randomUUID(), "Demonstration use. Kota laid."), "Demonstration use. Kota laid.");
  });
});
