import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { adminActivityLabel } from "./activity-labels";

describe("adminActivityLabel", () => {
  it("uses operator-facing copy for known events", () => {
    assert.equal(adminActivityLabel("profile_view"), "Passport page views");
    assert.equal(adminActivityLabel("job_apply"), "Job applications");
  });

  it("falls back to readable snake_case for unknown events", () => {
    assert.equal(adminActivityLabel("future_metric_x"), "Future metric x");
  });
});
