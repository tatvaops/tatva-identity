import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BOARD_WINDOW,
  SAMPLE_NETWORK_LEAD,
  boardPageFromAll,
  boardPageFromOne,
  boardResultSummary,
  countLiveRows,
  keepDashWithWord,
  liveCountLead,
  partition,
  passportStartLink,
  readBoardPage,
  showsRealChecks,
} from "./directory-shared";

const DEMO_ID = "a0000000-0000-4000-8000-000000000001";
const NETWORK_DEMO_ID = "b2100000-0000-4000-8000-00000000001e";
const LIVE_ID = "3f2c1d9e-7a4b-4c1d-9e2f-5b6a7c8d9e0f";

test("demonstration records never show verification, live records may", () => {
  assert.equal(showsRealChecks(DEMO_ID), false);
  assert.equal(showsRealChecks(NETWORK_DEMO_ID), false);
  assert.equal(showsRealChecks(LIVE_ID), true);
  // An unknown id is not a labelled demo record, so nothing is hidden for it.
  assert.equal(showsRealChecks(null), true);
});

test("a dash stays with the word before it", () => {
  assert.equal(keepDashWithWord("Demonstration contractor 31 \u2014 Bengaluru"), "Demonstration contractor 31\u00a0\u2014 Bengaluru");
  assert.equal(keepDashWithWord("Villa \u2013 phase 2"), "Villa\u00a0\u2013 phase 2");
  assert.equal(keepDashWithWord("Fit-out - Pune - HQ"), "Fit-out\u00a0- Pune\u00a0- HQ");
  // Hyphenated words and titles without a spaced dash are left alone.
  assert.equal(keepDashWithWord("Fit-out works"), "Fit-out works");
  assert.equal(keepDashWithWord("Aurum Habitat"), "Aurum Habitat");
});

test("partition keeps the order inside each part", () => {
  const people = ["Asha", "b", "Chitra", "d", "Esha"];
  const { first, second } = partition(people, (name) => name.length === 1);
  assert.deepEqual(first, ["Asha", "Chitra", "Esha"]);
  assert.deepEqual(second, ["b", "d"]);
  assert.deepEqual(partition([], () => true), { first: [], second: [] });
});

/* Boards: live counts, the sample fold and the passport link */

const ok = { configured: true, error: null } as const;
/** A bulk filler id, as the network seed writes them. */
const sampleId = (n: number) => `f2100000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
/** A curated demonstration id. */
const curatedId = (n: number) => `f0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
/** A live id (random v4 shape). */
const liveId = (n: number) => `3f2c1d9e-7a4b-4c1d-9e2f-${String(n).padStart(12, "0")}`;

function rows(spec: string) {
  // "L" live, "C" curated demo, "S" bulk sample, in board order.
  return [...spec].map((kind, index) => ({
    id: kind === "L" ? liveId(index) : kind === "C" ? curatedId(index) : sampleId(index + 1),
    title: kind === "S" ? `Demonstration role: Site engineer ${index}` : `Role ${index}`,
  }));
}

test("the masthead lead counts live records only and never prints a zero", () => {
  assert.equal(liveCountLead(12, "open role", true), "12 open roles.");
  assert.equal(liveCountLead(1, "open role", false), "1 open role.");
  assert.equal(liveCountLead(0, "open role", true), SAMPLE_NETWORK_LEAD);
  assert.equal(liveCountLead(0, "open role", false), null);
  assert.equal(liveCountLead(null, "open role", true), null);
  assert.equal(liveCountLead(undefined, "open role", true), null);
});

test("the masthead lead names the Demo records the list shows beside the live ones", () => {
  assert.equal(liveCountLead(1, "organisation", true, 8), "1 organisation, plus 8 Demo organisations.");
  assert.equal(liveCountLead(12, "organisation", true, 1), "12 organisations, plus 1 Demo organisation.");
  assert.equal(
    liveCountLead(2, { one: "service brand", other: "service brands" }, true, 3),
    "2 service brands, plus 3 Demo service brands.",
  );
  // Nothing beside the live ones, an unknown count or a count behind the live one (a stale cache) adds nothing.
  assert.equal(liveCountLead(12, "organisation", false, 0), "12 organisations.");
  assert.equal(liveCountLead(12, "organisation", true, null), "12 organisations.");
  assert.equal(liveCountLead(12, "organisation", true, -2), "12 organisations.");
  // No live record: the sample lead, never "0 organisations, plus …".
  assert.equal(liveCountLead(0, "organisation", true, 9), SAMPLE_NETWORK_LEAD);
  assert.equal(liveCountLead(null, "organisation", true, 9), null);
});

test("a board of openings never calls its Demo listings open", () => {
  assert.equal(liveCountLead(1, "open role", true, 5, "role"), "1 open role, plus 5 Demo roles.");
  assert.equal(liveCountLead(3, "open gig", true, 1, "gig"), "3 open gigs, plus 1 Demo gig.");
  assert.equal(liveCountLead(3, "open gig", false, 0, "gig"), "3 open gigs.");
  assert.equal(liveCountLead(0, "open role", true, 5, "role"), SAMPLE_NETWORK_LEAD);
});

test("live rows are those whose id is not a demonstration id", () => {
  const list = rows("LCSL");
  assert.equal(countLiveRows(list, (row) => row.id), 2);
  assert.equal(countLiveRows([], (row: { id: string }) => row.id), 0);
});

test("a whole board pages live and curated rows and folds the samples once, on page 1", () => {
  const list = rows("SSCSLSC");
  const first = boardPageFromAll(list, 1, 2);
  assert.deepEqual(first.rows.map((row) => row.title), ["Role 2", "Role 4"]);
  assert.equal(first.samples.length, 4);
  assert.equal(first.sampleCount, 4);
  assert.equal(first.total, 3);
  assert.equal(first.pagerTotal, 3);
  assert.equal(first.hasMore, true);
  assert.equal(first.instead, null);

  const second = boardPageFromAll(list, 2, 2);
  assert.deepEqual(second.rows.map((row) => row.title), ["Role 6"]);
  assert.equal(second.samples.length, 0, "the fold sits on the first page only");
  assert.equal(second.sampleCount, 4);
  assert.equal(second.hasMore, false);

  // Past the end: the last page that lists rows.
  assert.equal(boardPageFromAll(list, 5, 2).instead, 2);
});

test("a board of samples only lists nothing and keeps its fold on page 1", () => {
  const list = rows("SSS");
  const first = boardPageFromAll(list, 1, 24);
  assert.equal(first.rows.length, 0);
  assert.equal(first.samples.length, 3);
  assert.equal(first.total, 0);
  assert.equal(first.instead, null);
  assert.equal(boardPageFromAll(list, 3, 24).instead, 1);
});

test("a page read on its own folds its own samples and stops claiming the board total", () => {
  const read = { data: rows("LSL"), meta: ok, total: 140 };
  const folded = boardPageFromOne(read, 1, 3, true);
  assert.equal(folded.rows.length, 2);
  assert.equal(folded.samples.length, 1);
  assert.equal(folded.total, undefined);
  assert.equal(folded.pagerTotal, 140);
  assert.equal(folded.hasMore, true);

  const clean = boardPageFromOne({ data: rows("LL"), meta: ok, total: 140 }, 1, 2, true);
  assert.equal(clean.total, 140);

  // Fold off: every row stays in the list, as before.
  const plain = boardPageFromOne(read, 1, 3, false);
  assert.equal(plain.rows.length, 3);
  assert.equal(plain.samples.length, 0);
  assert.equal(plain.total, 140);
});

test("a page past the end redirects, a failed read never does", () => {
  assert.equal(boardPageFromOne({ data: [], meta: ok, total: 30 }, 4, 24, true).instead, 2);
  assert.equal(boardPageFromOne({ data: [], meta: ok, total: 0 }, 4, 24, true).instead, 1);
  assert.equal(boardPageFromOne({ data: [], meta: ok }, 1, 24, true).instead, null);
  assert.equal(boardPageFromOne({ data: [], meta: { configured: true, error: "timeout" } }, 4, 24, true).instead, null);
});

test("a small board is read whole in one request when the fold is on", async () => {
  const board = rows("SSSSCLSC");
  const calls: Array<{ page: number; pageSize: number }> = [];
  const read = async (options: { page: number; pageSize: number }) => {
    calls.push(options);
    const from = (options.page - 1) * options.pageSize;
    return { data: board.slice(from, from + options.pageSize), meta: ok, total: board.length };
  };
  const { view } = await readBoardPage(read, { page: 1, pageSize: 2, fold: true });
  assert.deepEqual(calls, [{ page: 1, pageSize: BOARD_WINDOW }]);
  assert.deepEqual(view.rows.map((row) => row.title), ["Role 4", "Role 5"]);
  assert.equal(view.total, 3);
  assert.equal(view.sampleCount, 5);
});

test("with the fold off the board reads exactly the page it shows", async () => {
  const board = rows("SSCL");
  const calls: Array<{ page: number; pageSize: number }> = [];
  const read = async (options: { page: number; pageSize: number }) => {
    calls.push(options);
    const from = (options.page - 1) * options.pageSize;
    return { data: board.slice(from, from + options.pageSize), meta: ok, total: board.length };
  };
  const { view } = await readBoardPage(read, { page: 2, pageSize: 2, fold: false });
  assert.deepEqual(calls, [{ page: 2, pageSize: 2 }]);
  assert.deepEqual(view.rows.map((row) => row.title), ["Role 2", "Role 3"]);
  assert.equal(view.samples.length, 0);
});

test("a large board falls back to one page at a time", async () => {
  const calls: Array<{ page: number; pageSize: number }> = [];
  const read = async (options: { page: number; pageSize: number }) => {
    calls.push(options);
    return { data: rows("LS").slice(0, options.pageSize), meta: ok, total: BOARD_WINDOW + 40 };
  };
  const { view } = await readBoardPage(read, { page: 3, pageSize: 24, fold: true });
  assert.deepEqual(calls, [
    { page: 1, pageSize: BOARD_WINDOW },
    { page: 3, pageSize: 24 },
  ]);
  assert.equal(view.rows.length, 1);
  assert.equal(view.samples.length, 1);
});

test("a failed whole-board read is reported, not retried or redirected", async () => {
  let calls = 0;
  const read = async () => {
    calls += 1;
    return { data: [] as Array<{ id: string; title: string }>, meta: { configured: true, error: "timeout" } };
  };
  const result = await readBoardPage(read, { page: 3, pageSize: 24, fold: true });
  assert.equal(calls, 1);
  assert.equal(result.read.meta.error, "timeout");
  assert.equal(result.view.instead, null);
  assert.equal(result.view.rows.length, 0);
});

test("Build your passport never leads to a directory", () => {
  assert.deepEqual(passportStartLink({ signedIn: false, hasProfile: false }), {
    href: "/auth/sign-in?next=/onboarding",
    label: "Build your passport",
  });
  assert.deepEqual(passportStartLink({ signedIn: true, hasProfile: false }), { href: "/onboarding", label: "Build your passport" });
  assert.deepEqual(passportStartLink({ signedIn: true, hasProfile: true }), { href: "/passport", label: "Open your passport" });
});

test("the result line counts listed rows, never samples, and never invents a total", () => {
  const input = { page: 1, pageSize: 24, noun: "organisation", filtered: false };
  const rows = (n: number) => Array.from({ length: n }, (_, i) => i);
  assert.equal(boardResultSummary({ rows: rows(12), samples: rows(30), total: 12, hasMore: false }, input), "Showing 12 organisations");
  assert.equal(boardResultSummary({ rows: rows(24), samples: [], total: 60, hasMore: true }, input), "Showing 1–24 of 60 organisations");
  assert.equal(
    boardResultSummary({ rows: rows(12), samples: [], total: 60, hasMore: false }, { ...input, page: 3 }),
    "Showing 49–60 of 60 organisations",
  );
  assert.equal(boardResultSummary({ rows: rows(1), samples: [], total: 1, hasMore: false }, input), "Showing 1 organisation");
  // A page read on its own that held samples has no list total: the range alone.
  assert.equal(boardResultSummary({ rows: rows(20), samples: rows(4), hasMore: true }, input), "Showing 1–20");
  assert.equal(boardResultSummary({ rows: rows(20), samples: rows(4), hasMore: false }, input), "Showing 20 organisations");
  assert.equal(boardResultSummary({ rows: [], samples: rows(30), total: 0, hasMore: false }, input), null);
  assert.equal(
    boardResultSummary({ rows: [], samples: rows(3), total: 0, hasMore: false }, { ...input, filtered: true }),
    "Only sample listings match",
  );
  assert.equal(
    boardResultSummary({ rows: [], samples: [], total: 0, hasMore: false }, { ...input, filtered: true }),
    "No organisations match",
  );
});
