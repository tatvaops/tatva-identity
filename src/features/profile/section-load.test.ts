import { test } from "node:test";
import assert from "node:assert/strict";
import {
  anySectionFailed,
  failedSectionNames,
  humanList,
  isRetryRender,
  loadFailed,
  retryHref,
  sectionState,
  showEmptySection,
  withoutRetryParam,
} from "./section-load";

const ok = { configured: true, error: null };
const failed = { configured: true, error: "Couldn't load this right now." };

test("a failed read is never reported as empty", () => {
  assert.equal(sectionState({ data: [], meta: failed }), "failed");
  assert.equal(sectionState({ data: [], meta: { configured: false, error: null } }), "failed");
  assert.equal(loadFailed(failed), true);
  assert.equal(loadFailed(ok), false);
});

test("a successful read is ready or genuinely empty", () => {
  assert.equal(sectionState({ data: [{ id: "1" }], meta: ok }), "ready");
  assert.equal(sectionState({ data: [], meta: ok }), "empty");
});

test("privacy wins: a withheld section never reports a failure or rows", () => {
  assert.equal(sectionState({ data: [], meta: failed }, false), "withheld");
  assert.equal(sectionState({ data: [{ id: "1" }], meta: ok }, false), "withheld");
});

test("anySectionFailed ignores false and missing entries", () => {
  assert.equal(anySectionFailed(undefined), false);
  assert.equal(anySectionFailed({}), false);
  assert.equal(anySectionFailed({ posts: false, skills: undefined }), false);
  assert.equal(anySectionFailed({ posts: false, skills: true }), true);
});

test("empty sections are shown to the owner only", () => {
  assert.equal(showEmptySection(true), true);
  assert.equal(showEmptySection(false), false);
});

test("failed section names follow the label order and skip sections a summary does not use", () => {
  const labels = { experiences: "work history", skills: "skills" };
  assert.deepEqual(failedSectionNames(undefined, labels), []);
  assert.deepEqual(failedSectionNames({ skills: true, experiences: true, posts: true }, labels), ["work history", "skills"]);
  assert.deepEqual(failedSectionNames({ posts: true, skills: false }, labels), []);
});

test("humanList joins names the way a sentence would", () => {
  assert.equal(humanList([]), "");
  assert.equal(humanList(["skills"]), "skills");
  assert.equal(humanList(["work history", "skills"]), "work history and skills");
  assert.equal(humanList(["work history", "skills", "projects"]), "work history, skills and projects");
});

test("projects: a failed list read is a failure, an empty one is not, and privacy never reports a failure", () => {
  const failedRead = { data: [], meta: { configured: true, error: "Could not load." } };
  const emptyRead = { data: [], meta: { configured: true, error: null } };
  assert.equal(sectionState(failedRead, true), "failed");
  assert.equal(sectionState(emptyRead, true), "empty");
  assert.equal(sectionState(failedRead, false), "withheld");
});

test("retry marker: detected, refreshed and removed without touching other params", () => {
  assert.equal(isRetryRender(undefined), false);
  assert.equal(isRetryRender({}), false);
  assert.equal(isRetryRender({ retry: "" }), false);
  assert.equal(isRetryRender({ retry: "1718" }), true);
  assert.equal(isRetryRender({ retry: ["1", "2"] }), true);
  assert.equal(retryHref("/professionals/a", "", 5), "/professionals/a?retry=5");
  assert.equal(retryHref("/professionals/a", "?ref=qr&retry=4", 5), "/professionals/a?ref=qr&retry=5");
  assert.equal(withoutRetryParam("/professionals/a", "?retry=5"), "/professionals/a");
  assert.equal(withoutRetryParam("/professionals/a", "?ref=qr&retry=5"), "/professionals/a?ref=qr");
});
