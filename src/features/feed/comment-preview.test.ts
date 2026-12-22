import assert from "node:assert/strict";
import { test } from "node:test";
import { commentPreview, isSendShortcut, viewAllCommentsLabel } from "./comment-preview";

test("a card shows the latest comment until the reader expands", () => {
  assert.deepEqual(commentPreview(["first", "second", "latest"], false), { shown: ["latest"], hiddenCount: 2 });
  assert.deepEqual(commentPreview(["first", "second", "latest"], true), {
    shown: ["first", "second", "latest"],
    hiddenCount: 0,
  });
});

test("zero or one comment needs no expanding", () => {
  assert.deepEqual(commentPreview([], false), { shown: [], hiddenCount: 0 });
  assert.deepEqual(commentPreview(["only"], false), { shown: ["only"], hiddenCount: 0 });
});

test("the preview never changes the caller's list", () => {
  const comments = ["a", "b"];
  const { shown } = commentPreview(comments, true);
  shown.push("c");
  assert.deepEqual(comments, ["a", "b"]);
});

test("the expand button names the real total", () => {
  assert.equal(viewAllCommentsLabel(2), "View both comments");
  assert.equal(viewAllCommentsLabel(3), "View all 3 comments");
  assert.equal(viewAllCommentsLabel(1200), "View all 1,200 comments");
});

test("only Ctrl+Enter or Cmd+Enter sends", () => {
  assert.equal(isSendShortcut({ key: "Enter", ctrlKey: true }), true);
  assert.equal(isSendShortcut({ key: "Enter", metaKey: true }), true);
  assert.equal(isSendShortcut({ key: "Enter" }), false);
  assert.equal(isSendShortcut({ key: "a", ctrlKey: true }), false);
});
