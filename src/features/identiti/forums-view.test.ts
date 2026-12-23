import assert from "node:assert/strict";
import { test } from "node:test";
import { SAMPLE_NETWORK_LEAD } from "./directory-shared";
import { forumMastheadLines, splitThreads, startDiscussionHref } from "./forums-view";

test("only entries with an open thread count as discussions", () => {
  const entries = [
    { id: "live", mapped: true, status: "active" },
    { id: "pending", mapped: false, status: "pending" },
    { id: "failed", mapped: false, status: "failed" },
    { id: "none", mapped: false, status: null },
  ];
  const { live, settingUp } = splitThreads(entries);
  assert.deepEqual(live.map((entry) => entry.id), ["live"]);
  assert.deepEqual(settingUp.map((entry) => entry.id), ["pending", "failed"]);
});

test("two pending threads are not two discussions", () => {
  const { live, settingUp } = splitThreads([
    { mapped: false, status: "pending" },
    { mapped: false, status: "pending" },
  ]);
  assert.equal(live.length, 0);
  assert.equal(settingUp.length, 2);
});

test("Start a discussion only shows when a brand or product is left to start, and points at a real picker", () => {
  const open = { mapped: false, status: null };
  const live = { mapped: true, status: "active" };
  const pending = { mapped: false, status: "pending" };
  // Every entry already has a thread or one being set up: no picker anywhere, so no button.
  assert.equal(startDiscussionHref([live, pending], 0), null);
  assert.equal(startDiscussionHref([], 0), null);
  // The picker is on this page.
  assert.equal(startDiscussionHref([live, open], 1), "#forum-pick");
  // This view (a search, or "With a thread") lists none to pick: the full hub does.
  assert.equal(startDiscussionHref([live, open], 0), "/forums#forum-pick");
});

const DEMO_ORG = "a0000000-0000-4000-8000-000000000001";
const SAMPLE_ORG = "b2100000-0000-4000-8000-000000000003";
const LIVE_ORG = "3f2c1d9e-7a4b-4c1d-9e2f-5b6a7c8d9e0f";
const LIVE_ORG_2 = "8d6e1f2a-3b4c-4d5e-8f6a-7b8c9d0e1f2a";

test("the forum masthead counts live brands and products, and names the Demo ones apart", () => {
  assert.deepEqual(
    forumMastheadLines([
      { demoId: DEMO_ORG, mapped: true },
      { demoId: SAMPLE_ORG, mapped: false },
    ]),
    { count: SAMPLE_NETWORK_LEAD, threads: null },
    "demonstration entries only: no number, and their threads are not counted",
  );
  assert.deepEqual(
    forumMastheadLines([
      { demoId: DEMO_ORG, mapped: true },
      { demoId: LIVE_ORG, mapped: false },
    ]),
    { count: "1 brand or product, plus 1 Demo brand or product.", threads: "No thread is live yet, so the first question can be yours." },
    "the filter pills count every entry, so the lead names the Demo one beside the live one",
  );
  assert.deepEqual(
    forumMastheadLines([
      { demoId: LIVE_ORG, mapped: true },
      { demoId: LIVE_ORG_2, mapped: false },
      { demoId: SAMPLE_ORG, mapped: true },
    ]),
    { count: "2 brands and products, plus 1 Demo brand or product.", threads: "1 has a thread so far." },
    "a Demo entry's thread is never counted",
  );
  assert.deepEqual(forumMastheadLines([]), { count: null, threads: null });
});

test("while new discussions are switched off, the masthead never invites a first question", () => {
  assert.deepEqual(forumMastheadLines([{ demoId: LIVE_ORG, mapped: false }], false), {
    count: "1 brand or product.",
    threads: "No thread is live yet.",
  });
  // Threads that exist are still counted: they open on Vantage Forums either way.
  assert.deepEqual(
    forumMastheadLines(
      [
        { demoId: LIVE_ORG, mapped: true },
        { demoId: LIVE_ORG_2, mapped: false },
      ],
      false,
    ),
    { count: "2 brands and products.", threads: "1 has a thread so far." },
  );
});
