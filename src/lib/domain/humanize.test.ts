import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { humanizeKey, labelFor } from "@/lib/domain/humanize";

describe("humanizeKey", () => {
  it("turns stored keys into sentence-case words", () => {
    assert.equal(humanizeKey("procurement_update"), "Procurement update");
    assert.equal(humanizeKey("milestone"), "Milestone");
    assert.equal(humanizeKey("project-update"), "Project update");
    assert.equal(humanizeKey("openToGigs"), "Open to gigs");
    assert.equal(humanizeKey("available_immediately"), "Available immediately");
    assert.equal(humanizeKey("week_1"), "Week 1");
  });

  it("sentence-cases values that were stored as titles or shouted", () => {
    assert.equal(humanizeKey("Execution Update"), "Execution update");
    assert.equal(humanizeKey("HIRING"), "Hiring");
    assert.equal(humanizeKey("  labor__update  "), "Labor update");
  });

  it("keeps trade and platform abbreviations upper case", () => {
    assert.equal(humanizeKey("mep_coordination"), "MEP coordination");
    assert.equal(humanizeKey("gst_verified"), "GST verified");
    assert.equal(humanizeKey("hse_officer"), "HSE officer");
    assert.equal(humanizeKey("ai_review"), "AI review");
    assert.equal(humanizeKey("site_qc_note"), "Site QC note");
  });

  it("does not upper-case abbreviations hidden inside longer words", () => {
    assert.equal(humanizeKey("idle_crew"), "Idle crew");
    assert.equal(humanizeKey("aid_station"), "Aid station");
  });

  it("gives an empty string for nothing", () => {
    assert.equal(humanizeKey(""), "");
    assert.equal(humanizeKey("   "), "");
    assert.equal(humanizeKey("___"), "");
    assert.equal(humanizeKey(null), "");
    assert.equal(humanizeKey(undefined), "");
  });
});

describe("labelFor", () => {
  const labels = { update: "Professional update", hiring: "Hiring" };

  it("prefers the caller's label and humanises unknown keys", () => {
    assert.equal(labelFor(labels, "update"), "Professional update");
    assert.equal(labelFor(labels, "project_completion"), "Project completion");
  });

  it("falls back when there is no key, and ignores inherited object keys", () => {
    assert.equal(labelFor(labels, null, "Post"), "Post");
    assert.equal(labelFor(labels, "", "Post"), "Post");
    assert.equal(labelFor(labels, "toString"), "To string");
    assert.equal(labelFor(labels, "constructor"), "Constructor");
  });
});
