import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { organisationMetrics } from "./org-metrics";

describe("organisationMetrics", () => {
  it("labels the people count as public team members", () => {
    const metrics = organisationMetrics({ peopleCount: 3, projects: [], services: [], reviewCount: 0, foundedYear: null });
    assert.deepEqual(metrics, [{ id: "team", label: "Public team members", value: "3" }]);
  });

  it("shows nothing when there is nothing to count", () => {
    assert.deepEqual(organisationMetrics({ peopleCount: 0, projects: [], services: [], reviewCount: 0, foundedYear: null }), []);
  });
});
