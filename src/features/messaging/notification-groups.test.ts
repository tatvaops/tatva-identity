import assert from "node:assert/strict";
import { test } from "node:test";
import {
  groupNotificationsByDay,
  groupNotificationsByIndiaDay,
  notificationDayKey,
  notificationExactTime,
  notificationTimeLabel,
} from "./notification-groups";

// Local-time constructors keep these tests independent of the machine's time zone.
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min);
const row = (id: string, date: Date) => ({ id, createdAt: date.toISOString() });

test("before the viewer's clock is known there is one group and no day label", () => {
  const items = [row("a", at(2026, 12, 15)), row("b", at(2026, 12, 1))];
  const groups = groupNotificationsByDay(items, null);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].key, "latest");
  assert.deepEqual(groups[0].rows.map((r) => r.id), ["a", "b"]);
});

test("splits by the local calendar day of the clock passed in", () => {
  const now = at(2026, 12, 15, 6, 0);
  const items = [
    row("just-after-midnight", at(2026, 12, 15, 0, 1)),
    row("late-yesterday", at(2026, 12, 14, 23, 59)),
    row("last-week", at(2026, 12, 8)),
  ];
  const groups = groupNotificationsByDay(items, now);
  assert.deepEqual(groups.map((g) => g.title), ["Today", "Earlier"]);
  assert.deepEqual(groups[0].rows.map((r) => r.id), ["just-after-midnight"]);
  assert.deepEqual(groups[1].rows.map((r) => r.id), ["late-yesterday", "last-week"]);
});

test("empty groups are left out and order within a group is kept", () => {
  const now = at(2026, 12, 15);
  assert.deepEqual(groupNotificationsByDay([], now), []);
  assert.deepEqual(groupNotificationsByDay([], null), []);
  const onlyToday = groupNotificationsByDay([row("b", at(2026, 12, 15, 9)), row("a", at(2026, 12, 15, 8))], now);
  assert.deepEqual(onlyToday.map((g) => g.key), ["today"]);
  assert.deepEqual(onlyToday[0].rows.map((r) => r.id), ["b", "a"]);
  const onlyEarlier = groupNotificationsByDay([row("x", at(2026, 11, 1))], now);
  assert.deepEqual(onlyEarlier.map((g) => g.key), ["earlier"]);
});

test("an unreadable date goes under Earlier", () => {
  const groups = groupNotificationsByDay([{ id: "bad", createdAt: "not a date" }], at(2026, 12, 15));
  assert.deepEqual(groups.map((g) => g.key), ["earlier"]);
});

/* ------------------------------------------------------------------ India days (actionable view) */

// 22 Dec 2026, 12:00 noon in India (06:30 UTC). Instants are written in UTC, so these tests
// give the same answer on any machine, as the page does on the server and in the browser.
const NOW = Date.UTC(2026, 11, 22, 6, 30);
const utc = (iso: string) => ({ id: iso, createdAt: iso });

test("India days decide the group, not UTC days", () => {
  assert.equal(notificationDayKey("2026-12-21T18:31:00.000Z", NOW), "today"); // 00:01 on 22 Dec in India
  assert.equal(notificationDayKey("2026-12-21T18:29:00.000Z", NOW), "yesterday"); // 23:59 on 21 Dec
  assert.equal(notificationDayKey("2026-12-20T03:30:00.000Z", NOW), "week");
  assert.equal(notificationDayKey("2026-12-16T03:30:00.000Z", NOW), "week"); // six days back
  assert.equal(notificationDayKey("2026-12-15T06:30:00.000Z", NOW), "earlier"); // seven days back
  assert.equal(notificationDayKey("2026-12-22T06:35:00.000Z", NOW), "today"); // a little ahead: clock drift
  assert.equal(notificationDayKey("not a date", NOW), "earlier");
});

test("groups come in order, empty ones are left out, and order inside is kept", () => {
  const groups = groupNotificationsByIndiaDay(
    [
      utc("2026-12-22T05:00:00.000Z"),
      utc("2026-12-22T01:00:00.000Z"),
      utc("2026-12-15T06:30:00.000Z"),
      utc("2026-12-20T03:30:00.000Z"),
      utc("nonsense"),
    ],
    NOW,
  );
  assert.deepEqual(
    groups.map((group) => [group.key, group.title, group.rows.map((row) => row.id)]),
    [
      ["today", "Today", ["2026-12-22T05:00:00.000Z", "2026-12-22T01:00:00.000Z"]],
      ["week", "Last 7 days", ["2026-12-20T03:30:00.000Z"]],
      ["earlier", "Earlier", ["2026-12-15T06:30:00.000Z", "nonsense"]],
    ],
  );
  assert.deepEqual(groupNotificationsByIndiaDay([], NOW), []);
});

test("times today count up from the server's clock", () => {
  const ago = (ms: number) => new Date(NOW - ms).toISOString();
  assert.equal(notificationTimeLabel(ago(30_000), NOW), "Just now");
  assert.equal(notificationTimeLabel(ago(-300_000), NOW), "Just now");
  assert.equal(notificationTimeLabel(ago(61_000), NOW), "1 minute ago");
  assert.equal(notificationTimeLabel(ago(59 * 60_000), NOW), "59 minutes ago");
  assert.equal(notificationTimeLabel(ago(60 * 60_000), NOW), "1 hour ago");
  assert.equal(notificationTimeLabel(ago(3 * 60 * 60_000 + 59 * 60_000), NOW), "3 hours ago");
});

test("older times say the clock, the weekday or the date, in India time", () => {
  assert.equal(notificationTimeLabel("2026-12-21T18:29:00.000Z", NOW), "11:59 pm");
  assert.equal(notificationTimeLabel("2026-12-20T18:35:00.000Z", NOW), "12:05 am"); // 21 Dec, 00:05
  assert.equal(notificationTimeLabel("2026-12-20T06:30:00.000Z", NOW), "Sun, 12:00 pm");
  assert.equal(notificationTimeLabel("2026-12-16T07:37:00.000Z", NOW), "Wed, 1:07 pm");
  assert.equal(notificationTimeLabel("2026-12-15T06:30:00.000Z", NOW), "15 Dec");
  assert.equal(notificationTimeLabel("2025-12-15T06:30:00.000Z", NOW), "15 Dec 2025");
  assert.equal(notificationTimeLabel("not a date", NOW), null);
});

test("the exact time reads in India time", () => {
  assert.equal(notificationExactTime("2026-12-22T06:30:00.000Z"), "22 Dec 2026, 12:00 pm IST");
  assert.equal(notificationExactTime("2026-12-31T18:45:00.000Z"), "1 Jan 2027, 12:15 am IST");
  assert.equal(notificationExactTime(""), null);
});
