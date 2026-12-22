import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bucketByWeek,
  chunk,
  createLimiter,
  describeWeekChange,
  istDayLabel,
  istWeekStart,
  lastCompleteWeeks,
  lastIstWeeks,
  weekOverWeek,
} from "./growth-metrics";

describe("istWeekStart", () => {
  it("returns Monday 00:00 IST as a UTC instant", () => {
    // Wednesday 16 Dec 2026, 10:00 IST.
    const start = istWeekStart(new Date("2026-12-16T04:30:00.000Z"));
    // Monday 14 Dec 2026 00:00 IST is Sunday 13 Dec 18:30 UTC.
    assert.equal(start.toISOString(), "2026-12-13T18:30:00.000Z");
  });

  it("treats late Sunday UTC as Monday in India", () => {
    // Sunday 13 Dec 2026 19:00 UTC is Monday 14 Dec 00:30 IST.
    assert.equal(istWeekStart(new Date("2026-12-13T19:00:00.000Z")).toISOString(), "2026-12-13T18:30:00.000Z");
    // One hour earlier is still Sunday night in India: the week before.
    assert.equal(istWeekStart(new Date("2026-12-13T18:00:00.000Z")).toISOString(), "2026-12-06T18:30:00.000Z");
  });

  it("is stable at the exact boundary", () => {
    const boundary = new Date("2026-12-13T18:30:00.000Z");
    assert.equal(istWeekStart(boundary).toISOString(), boundary.toISOString());
  });
});

describe("lastIstWeeks", () => {
  const weeks = lastIstWeeks(new Date("2026-12-16T04:30:00.000Z"), 12);

  it("returns consecutive weeks, oldest first, ending with the week in progress", () => {
    assert.equal(weeks.length, 12);
    assert.equal(weeks[11].startIso, "2026-12-13T18:30:00.000Z");
    assert.equal(weeks[11].inProgress, true);
    assert.equal(weeks.filter((week) => week.inProgress).length, 1);
    for (let index = 1; index < weeks.length; index += 1) {
      assert.equal(weeks[index].startIso, weeks[index - 1].endIso);
    }
  });

  it("labels each week by its Monday in India", () => {
    assert.equal(weeks[11].label, "14 Dec");
    assert.equal(weeks[10].label, "7 Dec");
    assert.equal(istDayLabel(new Date("2026-12-31T20:00:00.000Z")), "1 Jan");
  });
});

describe("bucketByWeek", () => {
  const weeks = lastIstWeeks(new Date("2026-12-16T04:30:00.000Z"), 3);

  it("counts timestamps into IST weeks", () => {
    const counts = bucketByWeek(
      [
        "2026-12-13T18:29:59.999Z", // Sunday 23:59 IST → previous week
        "2026-12-13T18:30:00.000Z", // Monday 00:00 IST → current week
        "2026-12-15T12:00:00+05:30",
        "2026-12-01T00:00:00.000Z", // two weeks back
      ],
      weeks,
    );
    assert.deepEqual(counts, [1, 1, 2]);
  });

  it("ignores values outside the window or unparseable", () => {
    const counts = bucketByWeek(["2020-01-01T00:00:00Z", "2030-01-01T00:00:00Z", "nope", null, undefined, ""], weeks);
    assert.deepEqual(counts, [0, 0, 0]);
  });

  it("returns an empty series for no weeks", () => {
    assert.deepEqual(bucketByWeek(["2026-12-15T00:00:00Z"], []), []);
  });
});

describe("weekOverWeek", () => {
  it("computes a rounded percentage change", () => {
    assert.deepEqual(weekOverWeek(15, 10), { kind: "up", diff: 5, percent: 50 });
    assert.deepEqual(weekOverWeek(2, 3), { kind: "down", diff: -1, percent: -33.3 });
    assert.deepEqual(weekOverWeek(4, 4), { kind: "flat", diff: 0, percent: 0 });
  });

  it("never divides by zero", () => {
    assert.deepEqual(weekOverWeek(0, 0), { kind: "none" });
    assert.deepEqual(weekOverWeek(7, 0), { kind: "new", diff: 7, percent: null });
    assert.deepEqual(weekOverWeek(0, 5), { kind: "down", diff: -5, percent: -100 });
  });

  it("refuses nonsense input", () => {
    assert.deepEqual(weekOverWeek(Number.NaN, 3), { kind: "none" });
    assert.deepEqual(weekOverWeek(3, -1), { kind: "none" });
  });

  it("describes the change in words", () => {
    assert.equal(describeWeekChange(weekOverWeek(15, 10)), "Up 50% on the week before");
    assert.equal(describeWeekChange(weekOverWeek(2, 3)), "Down 33.3% on the week before");
    assert.equal(describeWeekChange(weekOverWeek(7, 0)), "Up from 0 the week before");
    assert.equal(describeWeekChange(weekOverWeek(0, 0)), "No activity in the last two full weeks");
    assert.equal(describeWeekChange(weekOverWeek(4, 4)), "Same as the week before");
  });
});

describe("lastCompleteWeeks", () => {
  it("skips the week in progress", () => {
    assert.deepEqual(lastCompleteWeeks([1, 2, 3, 4]), { latest: 3, previous: 2 });
  });
  it("needs three weeks", () => {
    assert.equal(lastCompleteWeeks([1, 2]), null);
  });
});

describe("chunk", () => {
  it("splits into bounded groups", () => {
    assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
    assert.deepEqual(chunk([], 3), []);
  });
});

describe("createLimiter", () => {
  it("never runs more than the limit at once and returns every result", async () => {
    const run = createLimiter(2);
    let active = 0;
    let peak = 0;
    const results = await Promise.all(
      [1, 2, 3, 4, 5, 6, 7].map((value) =>
        run(async () => {
          active += 1;
          peak = Math.max(peak, active);
          await new Promise((resolve) => setTimeout(resolve, 2));
          active -= 1;
          return value * 2;
        }),
      ),
    );
    assert.deepEqual(results, [2, 4, 6, 8, 10, 12, 14]);
    assert.equal(peak, 2);
  });
  it("frees the slot when a task fails", async () => {
    const run = createLimiter(1);
    await assert.rejects(run(async () => Promise.reject(new Error("boom"))));
    assert.equal(await run(async () => "ok"), "ok");
  });
});
