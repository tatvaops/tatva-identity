import assert from "node:assert/strict";
import { test } from "node:test";
import { SEARCH_PREVIEW, browsePageSizes } from "./browse-sizes";

test("combined view loads each preview plus one row", () => {
  const sizes = browsePageSizes("all");
  assert.deepEqual(sizes, { people: 6, organisations: 6, projects: 5, jobs: 5, gigs: 5, services: 5, posts: 4 });
  for (const [kind, size] of Object.entries(sizes)) {
    assert.equal(size, SEARCH_PREVIEW[kind as keyof typeof sizes] + 1);
  }
});

test("a kind opened on its own keeps its usual first page; the others stay small", () => {
  const people = browsePageSizes("people");
  assert.equal(people.people, 24);
  assert.equal(people.organisations, 6);
  assert.equal(people.posts, 4);
  assert.equal(browsePageSizes("services").services, 80);
  assert.equal(browsePageSizes("posts").posts, 8);
});

test("skills have no page size of their own", () => {
  assert.equal("skills" in browsePageSizes("skills"), false);
  assert.deepEqual(browsePageSizes("skills"), browsePageSizes("all"));
});

test("no size ever exceeds a full page", () => {
  for (const entity of ["all", "people", "organisations", "projects", "jobs", "gigs", "skills", "services", "posts"] as const) {
    const sizes = browsePageSizes(entity);
    for (const [kind, size] of Object.entries(sizes)) {
      assert.ok(size >= 1 && size <= (kind === "services" ? 80 : 24), `${entity}/${kind}=${size}`);
    }
  }
});
