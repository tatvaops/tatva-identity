import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseProjectStatus, projectStatusLabel } from "./project-directory";

describe("project directory status", () => {
  it("accepts only the stored statuses", () => {
    assert.equal(parseProjectStatus("completed"), "completed");
    assert.equal(parseProjectStatus(" in_progress "), "in_progress");
    assert.equal(parseProjectStatus("handover"), "handover");
    assert.equal(parseProjectStatus("verified"), undefined);
    assert.equal(parseProjectStatus(""), undefined);
    assert.equal(parseProjectStatus(null), undefined);
  });

  it("does not throw on a repeated or non-text parameter", () => {
    assert.equal(parseProjectStatus(["a", "b"]), undefined);
    assert.equal(parseProjectStatus(["completed", "b"]), "completed");
    assert.equal(parseProjectStatus(3), undefined);
    assert.equal(parseProjectStatus({}), undefined);
    assert.equal(parseProjectStatus(undefined), undefined);
  });

  it("labels statuses in sentence case", () => {
    assert.equal(projectStatusLabel("in_progress"), "In progress");
    assert.equal(projectStatusLabel("handover"), "Handover");
    assert.equal(projectStatusLabel("completed"), "Completed");
    assert.equal(projectStatusLabel("site_open"), "site open");
  });
});
