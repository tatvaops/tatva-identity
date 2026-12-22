import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  APPLICATION_PIPELINE,
  applicantStatusLabel,
  applicationMoveOptions,
  applicationOutcome,
  applicationStageNumber,
  applicationStageSummary,
  applicationStageTabs,
  applicationStatusLabel,
  applicationTrackerGroup,
  canApplicantWithdraw,
  canApplyToListing,
  applicantMaySetStatus,
  canOperatorTransition,
  confirmsApplicationMove,
  countApplicationStages,
  formatApplicationDate,
  isFinalApplicationStatus,
  nextApplicationStage,
  normalizeApplicationStatus,
  operatorApplicationStatuses,
} from "./application-lifecycle";

describe("application lifecycle", () => {
  it("never presents hired as a public status label", () => {
    assert.equal(normalizeApplicationStatus("hired"), "accepted");
    assert.equal(applicationStatusLabel("hired"), "Selected");
  });

  it("keeps operator statuses honest", () => {
    assert.deepEqual(operatorApplicationStatuses("job"), [
      "submitted",
      "reviewing",
      "shortlisted",
      "interview",
      "accepted",
      "rejected",
    ]);
    assert.equal(applicationStatusLabel("interview"), "Interview");
    assert.equal(applicationStatusLabel("accepted"), "Selected");
    assert.ok(!operatorApplicationStatuses("job").includes("hired" as never));
  });

  it("blocks impossible operator transitions", () => {
    assert.equal(canOperatorTransition("submitted", "reviewing"), true);
    assert.equal(canOperatorTransition("accepted", "rejected"), false);
    assert.equal(canOperatorTransition("rejected", "submitted"), false);
    assert.equal(canOperatorTransition("withdrawn", "shortlisted"), false);
    assert.equal(canOperatorTransition("submitted", "withdrawn"), false);
    assert.equal(canApplicantWithdraw("submitted"), true);
    assert.equal(canApplicantWithdraw("accepted"), false);
  });

  it("blocks applications to closed or missing listings", () => {
    assert.equal(canApplyToListing({ closedAt: "2026-01-01T00:00:00Z" }), false);
    assert.equal(canApplyToListing({ exists: false }), false);
    assert.equal(canApplyToListing({ seats: 0 }), false);
    assert.equal(canApplyToListing({ closedAt: null, seats: 2 }), true);
    assert.equal(applicantMaySetStatus("withdrawn"), true);
    assert.equal(applicantMaySetStatus("accepted"), false);
  });
});

describe("hiring pipeline", () => {
  it("offers one next step per open stage and none once the application ended", () => {
    assert.deepEqual(nextApplicationStage("submitted"), { status: "reviewing", label: "Mark reviewed", final: false });
    assert.deepEqual(nextApplicationStage("reviewing"), { status: "shortlisted", label: "Shortlist", final: false });
    assert.deepEqual(nextApplicationStage("shortlisted"), { status: "interview", label: "Move to interview", final: false });
    assert.deepEqual(nextApplicationStage("interview"), { status: "accepted", label: "Select", final: true });
    assert.equal(nextApplicationStage("accepted"), null);
    assert.equal(nextApplicationStage("rejected"), null);
    assert.equal(nextApplicationStage("withdrawn"), null);
    // Legacy values follow their current stage.
    assert.equal(nextApplicationStage("pending")?.status, "reviewing");
    assert.equal(nextApplicationStage("hired"), null);
  });

  it("lists every other allowed stage in the move menu, Rejected last, and nothing for ended ones", () => {
    const fromApplied = applicationMoveOptions("submitted");
    assert.deepEqual(
      fromApplied.map((step) => step.status),
      ["reviewing", "shortlisted", "interview", "accepted", "rejected"],
    );
    assert.deepEqual(
      fromApplied.filter((step) => step.final).map((step) => step.label),
      ["Selected", "Rejected"],
    );
    assert.deepEqual(
      applicationMoveOptions("shortlisted").map((step) => step.status),
      ["submitted", "reviewing", "interview", "accepted", "rejected"],
    );
    assert.ok(!applicationMoveOptions("interview").some((step) => step.status === "withdrawn"));
    assert.deepEqual(applicationMoveOptions("accepted"), []);
    assert.deepEqual(applicationMoveOptions("rejected"), []);
    assert.deepEqual(applicationMoveOptions("withdrawn"), []);
  });

  it("asks before the moves that cannot be undone", () => {
    assert.equal(confirmsApplicationMove("accepted"), true);
    assert.equal(confirmsApplicationMove("hired"), true);
    assert.equal(confirmsApplicationMove("rejected"), true);
    assert.equal(confirmsApplicationMove("shortlisted"), false);
    assert.equal(isFinalApplicationStatus("withdrawn"), true);
    assert.equal(isFinalApplicationStatus("interview"), false);
  });

  it("numbers stages on the five-step line only", () => {
    assert.equal(APPLICATION_PIPELINE.length, 5);
    assert.equal(applicationStageNumber("submitted"), 1);
    assert.equal(applicationStageNumber("shortlisted"), 3);
    assert.equal(applicationStageNumber("accepted"), 5);
    assert.equal(applicationStageNumber("rejected"), null);
    assert.equal(applicationStageNumber("withdrawn"), null);
  });

  it("counts stages from the rows and folds legacy values", () => {
    const counts = countApplicationStages(["submitted", "pending", "shortlisted", "hired", "withdrawn", "rejected"]);
    assert.equal(counts.total, 6);
    assert.equal(counts.active, 3);
    assert.equal(counts.byStatus.submitted, 2);
    assert.equal(counts.byStatus.accepted, 1);
    assert.equal(counts.byStatus.interview, 0);
    const empty = countApplicationStages([]);
    assert.equal(empty.total, 0);
    assert.equal(empty.active, 0);
  });

  it("shows the pipeline tabs in order and Withdrawn only when someone withdrew", () => {
    const quiet = applicationStageTabs(countApplicationStages(["submitted", "shortlisted"]));
    assert.deepEqual(
      quiet.map((tab) => `${tab.label} ${tab.count}`),
      ["All 2", "Applied 1", "Reviewed 0", "Shortlisted 1", "Interview 0", "Selected 0", "Rejected 0"],
    );
    const withdrawn = applicationStageTabs(countApplicationStages(["withdrawn"]));
    assert.equal(withdrawn.at(-1)?.key, "withdrawn");
    assert.equal(withdrawn.at(-1)?.count, 1);
  });

  it("summarises only the stages that hold someone", () => {
    assert.equal(applicationStageSummary(countApplicationStages(["shortlisted", "submitted", "shortlisted"])), "Applied 1 · Shortlisted 2");
    assert.equal(applicationStageSummary(countApplicationStages([])), "");
  });
});

describe("application wording", () => {
  it("tells the applicant and the employer the same outcome in their own words", () => {
    assert.equal(applicationOutcome("withdrawn", "applicant")?.sentence, "You withdrew this application.");
    assert.equal(applicationOutcome("withdrawn", "organisation")?.sentence, "The applicant withdrew this application.");
    assert.equal(applicationOutcome("rejected", "applicant")?.label, "Not taken forward");
    assert.equal(applicationOutcome("rejected", "applicant")?.sentence, "Not taken forward by the employer.");
    assert.equal(applicationOutcome("accepted", "organisation")?.sentence, "This applicant was selected.");
    assert.equal(applicationOutcome("rejected", "organisation")?.label, "Rejected");
    assert.equal(applicationOutcome("hired", "applicant")?.tone, "success");
    assert.equal(applicationOutcome("interview", "applicant"), null);
    assert.equal(applicantStatusLabel("rejected"), "Not taken forward");
    assert.equal(applicantStatusLabel("reviewing"), "Reviewed");
  });

  it("groups the tracker by outcome and by whether the opening still stands", () => {
    assert.equal(applicationTrackerGroup({ status: "submitted" }), "active");
    assert.equal(applicationTrackerGroup({ status: "interview", openingClosed: true }), "closed");
    assert.equal(applicationTrackerGroup({ status: "rejected", openingClosed: true }), "closed");
    // A failed read of the opening claims nothing: the status alone decides.
    assert.equal(applicationTrackerGroup({ status: "shortlisted" }), "active");
    assert.equal(applicationTrackerGroup({ status: "reviewing", openingGone: true }), "closed");
    assert.equal(applicationTrackerGroup({ status: "accepted" }), "closed");
    assert.equal(applicationTrackerGroup({ status: "withdrawn" }), "closed");
  });
});

describe("application dates", () => {
  it("prints the India calendar day whatever the runtime's zone", () => {
    // 20:00 UTC on 3 Mar is 01:30 on 4 Mar in India.
    assert.equal(formatApplicationDate("2026-03-03T20:00:00Z"), "4 Mar 2026");
    assert.equal(formatApplicationDate("2026-03-03T18:29:59Z"), "3 Mar 2026");
    assert.equal(formatApplicationDate("2026-12-15T05:00:00+00:00"), "15 Dec 2026");
    assert.equal(formatApplicationDate("2026-09-01T00:00:00Z"), "1 Sep 2026");
    assert.equal(formatApplicationDate("2026-12-31T19:00:00Z"), "1 Jan 2027");
  });

  it("gives null for a missing or unreadable value", () => {
    assert.equal(formatApplicationDate(""), null);
    assert.equal(formatApplicationDate(null), null);
    assert.equal(formatApplicationDate(undefined), null);
    assert.equal(formatApplicationDate("not a date"), null);
  });
});
