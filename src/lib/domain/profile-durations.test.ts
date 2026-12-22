import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatMonthIndex,
  formatMonths,
  formatRoleRange,
  roleSpan,
  sortExperiencesForTimeline,
  spanMonths,
  totalExperienceMonths,
} from "./profile-durations";

/** 22 Dec 2026, the day the review read the code. */
const NOW = new Date(Date.UTC(2026, 11, 22));

function role(startDate: string | null, endDate: string | null, isCurrent = false) {
  return { startDate, endDate, isCurrent };
}

describe("roles with an end date still ahead", () => {
  const contract = role("2025-01-01", "2027-12-31");

  it("counts only the months already worked", () => {
    const span = roleSpan(contract, NOW);
    assert.ok(span);
    assert.equal(span.ongoing, true);
    assert.equal(formatMonthIndex(span.end), "Dec 2026");
    assert.equal(span.declaredEnd !== null && formatMonthIndex(span.declaredEnd), "Dec 2027");
    assert.equal(spanMonths(span), 24);
    assert.equal(formatMonths(spanMonths(span)), "2 yrs");
  });

  it("keeps the declared end month in the printed range", () => {
    assert.equal(formatRoleRange(contract, NOW), "Jan 2025 – Dec 2027");
  });

  it("does not add future months to time in roles", () => {
    assert.equal(totalExperienceMonths([contract], NOW), 24);
    // An earlier finished role that overlaps is still counted once.
    assert.equal(totalExperienceMonths([contract, role("2024-07-01", "2025-06-30")], NOW), 30);
  });

  it("sorts a running contract with the current roles", () => {
    const sorted = sortExperiencesForTimeline(
      [
        { id: "finished", ...role("2019-01-01", "2024-12-31") },
        { id: "contract", ...contract },
      ],
      NOW,
    );
    assert.deepEqual(sorted.map((row) => row.id), ["contract", "finished"]);
  });

  it("counts nothing for a role that has not started", () => {
    const upcoming = role("2027-03-01", "2027-09-30");
    assert.equal(roleSpan(upcoming, NOW), null);
    assert.equal(totalExperienceMonths([upcoming], NOW), 0);
    // Its dates are still shown as entered.
    assert.equal(formatRoleRange(upcoming, NOW), "Mar 2027 – Sep 2027");
  });
});

describe("finished and current roles", () => {
  it("leaves past roles as they were", () => {
    const span = roleSpan(role("2021-03-01", "2023-06-30"), NOW);
    assert.equal(span?.ongoing, false);
    assert.equal(spanMonths(span), 28);
    assert.equal(formatRoleRange(role("2021-03-01", "2023-06-30"), NOW), "Mar 2021 – Jun 2023");
  });

  it("ends the declared month itself, not the month after", () => {
    const span = roleSpan(role("2026-01-01", "2026-12-15"), NOW);
    assert.equal(span?.ongoing, false);
    assert.equal(spanMonths(span), 12);
  });

  it("runs current roles to today and ignores a stored end date on them", () => {
    const span = roleSpan(role("2026-01-01", "2030-01-01", true), NOW);
    assert.equal(span?.ongoing, true);
    assert.equal(span?.declaredEnd, null);
    assert.equal(spanMonths(span), 12);
    assert.equal(formatRoleRange(role("2026-01-01", "2030-01-01", true), NOW), "Jan 2026 – Present");
  });

  it("rejects reversed ranges in both the span and the label", () => {
    assert.equal(roleSpan(role("2022-05-01", "2021-01-01"), NOW), null);
    assert.equal(formatRoleRange(role("2022-05-01", "2021-01-01"), NOW), null);
  });
});
