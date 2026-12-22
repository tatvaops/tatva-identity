import assert from "node:assert/strict";
import { test } from "node:test";
import { searchReadState } from "./read-failures";

const base = { entity: "all", failedKinds: [], totalShown: 0, configured: true, error: null } as const;

test("no failed read: no error and nothing missing, even with no rows", () => {
  assert.deepEqual(searchReadState(base), { hardError: null, missingKinds: [], missingTitle: null });
  assert.equal(searchReadState({ ...base, totalShown: 12 }).missingTitle, null);
});

test("a failed read with nothing else to show is an error, not 'no matches'", () => {
  const state = searchReadState({ ...base, failedKinds: ["jobs"], error: "timeout" });
  assert.equal(state.hardError, "timeout");
  assert.deepEqual(state.missingKinds, []);
  assert.ok(searchReadState({ ...base, failedKinds: ["jobs"] }).hardError);
});

test("a failed read beside other rows names the missing kinds in page order", () => {
  const state = searchReadState({ ...base, failedKinds: ["services", "jobs", "people"], totalShown: 7, error: "timeout" });
  assert.equal(state.hardError, null);
  assert.deepEqual(state.missingKinds, ["people", "jobs", "services"]);
  assert.equal(state.missingTitle, "Couldn't load people, jobs and services");
  assert.equal(searchReadState({ ...base, failedKinds: ["gigs"], totalShown: 1 }).missingTitle, "Couldn't load gigs");
  assert.equal(
    searchReadState({ ...base, failedKinds: ["gigs", "posts"], totalShown: 1 }).missingTitle,
    "Couldn't load gigs and posts",
  );
});

test("a kind that loaded only in part is named as incomplete, not as missing", () => {
  const partial = { ...base, partialKinds: ["people"] };
  assert.equal(searchReadState({ ...partial, totalShown: 4 }).missingTitle, "Couldn't load all people");
  assert.equal(
    searchReadState({ ...partial, failedKinds: ["jobs"], totalShown: 4 }).missingTitle,
    "Couldn't load all people and jobs",
  );
  // A kind that failed outright is simply missing.
  assert.equal(searchReadState({ ...partial, failedKinds: ["people"], totalShown: 4 }).missingTitle, "Couldn't load people");
  // With nothing to show, an incomplete read is an error rather than "no matches".
  assert.ok(searchReadState(partial).hardError);
  assert.equal(searchReadState({ ...partial, entity: "jobs", totalShown: 4 }).missingTitle, null);
});

test("a kind opened on its own only reports its own failed read", () => {
  // Jobs failed, the people view is open and loaded: nothing to report.
  assert.deepEqual(searchReadState({ ...base, entity: "people", failedKinds: ["jobs"], totalShown: 3, error: "x" }), {
    hardError: null,
    missingKinds: [],
    missingTitle: null,
  });
  // Jobs failed, the people view is open and honestly empty: still not an error.
  assert.equal(searchReadState({ ...base, entity: "people", failedKinds: ["jobs"], error: "x" }).hardError, null);
  // The jobs view itself is an error.
  assert.equal(searchReadState({ ...base, entity: "jobs", failedKinds: ["jobs"], error: "x" }).hardError, "x");
});

test("an unconfigured database is left to the setup notice", () => {
  assert.deepEqual(searchReadState({ ...base, configured: false, failedKinds: ["people"], error: "x" }), {
    hardError: null,
    missingKinds: [],
    missingTitle: null,
  });
});

test("unknown kinds are ignored", () => {
  assert.equal(searchReadState({ ...base, failedKinds: ["widgets"], totalShown: 2 }).missingTitle, null);
});
