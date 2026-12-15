import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applicationInboxCounts, filterApplications } from "./application-inbox";

describe("application inbox", () => {
  const rows = [
    { kind: "job" as const, status: "submitted" },
    { kind: "job" as const, status: "hired" },
    { kind: "gig" as const, status: "withdrawn" },
  ];

  it("counts live applications and folds hired into selected", () => {
    const counts = applicationInboxCounts(rows);
    assert.equal(counts.total, 3);
    assert.equal(counts.jobs, 2);
    assert.equal(counts.gigs, 1);
    assert.equal(counts.active, 1);
    assert.equal(counts.byStatus.submitted, 1);
    assert.equal(counts.byStatus.accepted, 1);
    assert.equal(counts.byStatus.withdrawn, 1);
  });

  it("filters by kind and status without inventing a status", () => {
    assert.equal(filterApplications(rows, { kind: "gig" }).length, 1);
    assert.equal(filterApplications(rows, { status: "accepted" }).length, 1);
    assert.equal(filterApplications(rows, { status: "nope" }).length, 3);
  });
});
