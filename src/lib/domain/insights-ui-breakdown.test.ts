import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeBreakdown, passportBreakdown } from "./insights-ui-breakdown";
import type { PassportComponent } from "./passport-strength";

const item = (id: string, status: PassportComponent["status"]): PassportComponent => ({
  id,
  label: id,
  complete: status !== "not_provided",
  status,
  detail: "",
});

describe("passport breakdown", () => {
  it("counts items by status and picks the first missing one", () => {
    const breakdown = passportBreakdown([
      item("identity", "verified"),
      item("skills", "present"),
      item("photo", "not_provided"),
      item("projects", "not_provided"),
    ]);
    assert.equal(breakdown.verified, 1);
    assert.equal(breakdown.added, 1);
    assert.equal(breakdown.missing, 2);
    assert.equal(breakdown.total, 4);
    assert.equal(breakdown.nextStep?.id, "photo");
    assert.equal(describeBreakdown(breakdown), "1 of 4 items verified, 1 added without verification, 2 missing.");
  });

  it("is honest when there is nothing to count", () => {
    const breakdown = passportBreakdown([]);
    assert.equal(breakdown.nextStep, null);
    assert.equal(describeBreakdown(breakdown), "No passport items to show.");
  });
});
