import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { classificationLabel, occupationLabel } from "./classification";

describe("classification labels", () => {
  it("turns stored enums into words a person would say", () => {
    assert.equal(classificationLabel("regular_employee"), "Employee");
    assert.equal(classificationLabel("gig_spot_worker"), "Gig worker");
    assert.equal(classificationLabel("vendor_subcontractor_gang"), "Subcontractor gang");
    assert.equal(classificationLabel("Interiors director"), "Interiors director");
    assert.equal(classificationLabel("  "), null);
    assert.equal(classificationLabel(null), null);
  });

  it("labels occupation modes in plain language", () => {
    assert.equal(occupationLabel("white_collar"), "Professional");
    assert.equal(occupationLabel("blue_collar"), "Gig worker");
    assert.equal(occupationLabel("contractor"), "Contractor");
    assert.equal(occupationLabel(null), null);
  });
});
