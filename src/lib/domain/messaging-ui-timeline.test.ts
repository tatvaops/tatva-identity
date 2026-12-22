import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildTimeline, dayKey, dayLabel, linkifyParts, unreadBoundary } from "./messaging-ui-timeline";

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();
const msg = (id: string, senderId: string, createdAt: string, readAt: string | null = "read") => ({
  id,
  senderId,
  body: id,
  readAt,
  createdAt,
});

describe("thread timeline", () => {
  const now = new Date(2026, 11, 14, 12);

  it("labels recent days honestly", () => {
    assert.equal(dayLabel(at(14, 9), now), "Today");
    assert.equal(dayLabel(at(13, 9), now), "Yesterday");
    assert.equal(dayLabel("not a date", now), "Earlier");
    assert.equal(dayKey("nope"), "unknown");
  });

  it("inserts one day separator per calendar day", () => {
    const items = buildTimeline([msg("a", "me", at(13, 9)), msg("b", "me", at(14, 9)), msg("c", "you", at(14, 10))], "me", { now });
    assert.deepEqual(
      items.filter((i) => i.type === "day").map((i) => (i.type === "day" ? i.label : "")),
      ["Yesterday", "Today"],
    );
  });

  it("groups consecutive messages from one sender within the window", () => {
    const items = buildTimeline(
      [msg("a", "me", at(14, 9, 0)), msg("b", "me", at(14, 9, 2)), msg("c", "me", at(14, 9, 30)), msg("d", "you", at(14, 9, 31))],
      "me",
      { now },
    ).filter((i) => i.type === "message");
    const flags = items.map((i) => (i.type === "message" ? [i.key, i.firstInGroup, i.lastInGroup] : null));
    assert.deepEqual(flags, [
      ["a", true, false],
      ["b", false, true],
      ["c", true, true],
      ["d", true, true],
    ]);
  });

  it("places the unread divider before the first unread message from someone else", () => {
    const items = buildTimeline(
      [msg("a", "you", at(14, 9)), msg("b", "you", at(14, 9, 1), null), msg("c", "me", at(14, 9, 2), null), msg("d", "you", at(14, 9, 3), null)],
      "me",
      { now },
    );
    const index = items.findIndex((i) => i.type === "unread");
    assert.equal(items[index + 1]?.key, "b");
    const divider = items[index];
    assert.equal(divider?.type === "unread" ? divider.count : -1, 2);
    const b = items[index + 1];
    assert.equal(b?.type === "message" && b.firstInGroup, true);
    const a = items[index - 1];
    assert.equal(a?.type === "message" && a.lastInGroup, true);
  });

  it("can defer day separators until the viewer's time zone is known", () => {
    const items = buildTimeline([msg("a", "me", at(13, 23, 58)), msg("b", "me", at(14, 0, 1))], "me", { now, showDays: false });
    assert.equal(items.some((i) => i.type === "day"), false);
    const b = items.find((i) => i.key === "b");
    assert.equal(b?.type === "message" && b.firstInGroup, false);
  });

  it("omits the divider when everything is read or disabled", () => {
    assert.equal(buildTimeline([msg("a", "you", at(14, 9))], "me", { now }).some((i) => i.type === "unread"), false);
    assert.equal(
      buildTimeline([msg("a", "you", at(14, 9), null)], "me", { now, showUnread: false }).some((i) => i.type === "unread"),
      false,
    );
  });

  it("keeps a snapshotted divider after the rows are marked read", () => {
    const opened = [msg("a", "you", at(14, 9)), msg("b", "you", at(14, 9, 1), null), msg("c", "you", at(14, 9, 2), null)];
    const snapshot = unreadBoundary(opened, "me");
    assert.deepEqual(snapshot, { firstUnreadId: "b", count: 2 });
    const refreshed = opened.map((m) => ({ ...m, readAt: "read" }));
    assert.equal(buildTimeline(refreshed, "me", { now }).some((i) => i.type === "unread"), false);
    const items = buildTimeline(refreshed, "me", { now, unread: snapshot });
    const index = items.findIndex((i) => i.type === "unread");
    assert.equal(items[index + 1]?.key, "b");
    const divider = items[index];
    assert.equal(divider?.type === "unread" ? divider.count : -1, 2);
  });

  it("lets a null or stale snapshot suppress the divider", () => {
    const rows = [msg("a", "you", at(14, 9), null)];
    assert.equal(unreadBoundary([msg("a", "me", at(14, 9), null)], "me"), null);
    assert.equal(buildTimeline(rows, "me", { now, unread: null }).some((i) => i.type === "unread"), false);
    assert.equal(
      buildTimeline(rows, "me", { now, unread: { firstUnreadId: "gone", count: 1 } }).some((i) => i.type === "unread"),
      false,
    );
  });
});

describe("linkify", () => {
  it("links http(s) and www URLs and trims punctuation", () => {
    const parts = linkifyParts("See https://example.com/a?b=1. Also (www.tatva.in) ok");
    assert.deepEqual(
      parts.filter((p) => p.type === "link").map((p) => (p.type === "link" ? p.href : "")),
      ["https://example.com/a?b=1", "https://www.tatva.in"],
    );
    assert.equal(parts.map((p) => p.value).join(""), "See https://example.com/a?b=1. Also (www.tatva.in) ok");
  });

  it("never links other schemes", () => {
    const parts = linkifyParts("javascript:alert(1) and data:text/html,hi");
    assert.equal(parts.every((p) => p.type === "text"), true);
  });

  it("keeps balanced parentheses inside a URL", () => {
    const [link] = linkifyParts("https://en.wikipedia.org/wiki/Foo_(bar)").filter((p) => p.type === "link");
    assert.equal(link?.value, "https://en.wikipedia.org/wiki/Foo_(bar)");
  });
});
