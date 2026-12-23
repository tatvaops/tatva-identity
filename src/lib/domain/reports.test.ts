import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isReportEntityKind,
  isReportResolution,
  normaliseReportReason,
  parseReportReason,
  parseReportStatusFilter,
  reportRefusalMessage,
  reportResolutionRefusal,
  reportStatusLabel,
  reportTarget,
} from "./reports";

describe("report status", () => {
  it("labels the three outcomes a member can see", () => {
    assert.equal(reportStatusLabel("open"), "Open");
    assert.equal(reportStatusLabel("actioned"), "Action taken");
    assert.equal(reportStatusLabel("dismissed"), "Closed, no action");
    assert.equal(reportStatusLabel("other"), "Open");
  });
});

describe("report reason", () => {
  it("normalises whitespace and control characters", () => {
    assert.equal(normaliseReportReason("  Spam\n\tlink  "), "Spam link");
  });

  it("requires 4–280 characters", () => {
    assert.equal(parseReportReason("no").ok, false);
    assert.equal(parseReportReason("Spam listing").ok, true);
    assert.equal(parseReportReason("x".repeat(281)).ok, false);
  });
});

describe("report kinds and resolution", () => {
  it("accepts known entity kinds and resolutions", () => {
    assert.equal(isReportEntityKind("post"), true);
    assert.equal(isReportEntityKind("invoice"), false);
    assert.equal(isReportResolution("actioned"), true);
    assert.equal(isReportResolution("open"), false);
  });

  it("defaults the queue filter to open", () => {
    assert.equal(parseReportStatusFilter(undefined), "open");
    assert.equal(parseReportStatusFilter("all"), "all");
    assert.equal(parseReportStatusFilter("dismissed"), "dismissed");
  });
});

describe("report refusal copy", () => {
  it("maps database refusal reasons", () => {
    assert.match(reportRefusalMessage("own_content"), /own/);
    assert.match(reportRefusalMessage("rate_limited"), /hour/);
    assert.match(reportResolutionRefusal("not_open"), /already closed/i);
  });
});

describe("reportTarget", () => {
  it("labels posts, people and listings for the operator queue", () => {
    assert.equal(reportTarget("post", { id: "1", body: "Hello site" }).label, "Hello site");
    assert.equal(
      reportTarget("profile", { id: "1", full_name: "Ananya Rao", handle: "ananya-rao" }).label,
      "Ananya Rao (@ananya-rao)",
    );
    assert.equal(reportTarget("job", { id: "1", title: "Site engineer", admin_hidden: true }).held, true);
    assert.equal(reportTarget("missing", null).label, "Removed or unavailable");
  });
});
