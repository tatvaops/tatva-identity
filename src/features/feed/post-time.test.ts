import assert from "node:assert/strict";
import { test } from "node:test";
import { exactPostTime, postAgo } from "./post-time";

const NOW = new Date("2026-12-22T12:00:00Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

test("recent posts read in minutes and hours", () => {
  assert.equal(postAgo(ago(5_000), NOW), "Just now");
  assert.equal(postAgo(ago(59_999), NOW), "Just now");
  assert.equal(postAgo(ago(MIN), NOW), "1 min ago");
  assert.equal(postAgo(ago(44 * MIN + 59_000), NOW), "44 min ago");
  assert.equal(postAgo(ago(HOUR), NOW), "1 hour ago");
  assert.equal(postAgo(ago(23 * HOUR + 59 * MIN), NOW), "23 hours ago");
});

test("the last week reads in days", () => {
  assert.equal(postAgo(ago(DAY), NOW), "1 day ago");
  assert.equal(postAgo(ago(6 * DAY + 23 * HOUR), NOW), "6 days ago");
});

test("older posts show the date, with the year only when it differs", () => {
  assert.equal(postAgo("2026-12-01T12:00:00Z", NOW), "1 Dec");
  assert.equal(postAgo("2025-11-14T12:00:00Z", NOW), "14 Nov 2025");
});

test("a time slightly in the future reads as just now", () => {
  assert.equal(postAgo(new Date(NOW.getTime() + 20_000).toISOString(), NOW), "Just now");
});

test("an unreadable time gives no label", () => {
  assert.equal(postAgo("not a date", NOW), null);
  assert.equal(postAgo("", NOW), null);
  assert.equal(postAgo(null, NOW), null);
  assert.equal(postAgo(undefined, NOW), null);
  assert.equal(exactPostTime("nope"), "");
  assert.equal(exactPostTime(null), "");
});

test("the exact time names the day, month and year", () => {
  const label = exactPostTime("2026-12-14T06:30:00Z");
  assert.match(label, /2026/);
  assert.match(label, /Dec/);
});
