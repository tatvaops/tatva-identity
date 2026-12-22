import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FOLLOWING_SOURCE_CAP,
  feedViewHref,
  followingAuthorFilter,
  followingSourceCount,
  followingSources,
  parseFeedView,
  railRows,
} from "./feed-filter";

const VIEWER = "11111111-1111-4111-8111-111111111111";
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const ORG = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";

test("only ?view=following picks the Following view", () => {
  assert.equal(parseFeedView("following"), "following");
  assert.equal(parseFeedView(" Following "), "following");
  assert.equal(parseFeedView(["following", "all"]), "following");
  assert.equal(parseFeedView("all"), "all");
  assert.equal(parseFeedView("connections"), "all");
  assert.equal(parseFeedView(undefined), "all");
  assert.equal(parseFeedView(null), "all");
  assert.equal(parseFeedView([]), "all");
});

test("All stays plain /feed so existing links keep working", () => {
  assert.equal(feedViewHref("all"), "/feed");
  assert.equal(feedViewHref("following"), "/feed?view=following");
});

test("connections and followed people are sources, each once, never the viewer", () => {
  const sources = followingSources({
    viewerId: VIEWER,
    connections: [
      { requester_id: VIEWER, addressee_id: A },
      { requester_id: B, addressee_id: VIEWER },
    ],
    follows: [{ person_id: A }, { person_id: C }, { person_id: VIEWER }, { organisation_id: ORG }],
  });
  assert.deepEqual(sources, { people: [A, B, C], organisations: [ORG] });
  assert.equal(followingSourceCount(sources), 4);
});

test("blocked and muted people are left out", () => {
  const sources = followingSources({
    viewerId: VIEWER,
    connections: [{ requester_id: VIEWER, addressee_id: A }],
    follows: [{ person_id: B }],
    hidden: new Set([A]),
  });
  assert.deepEqual(sources.people, [B]);
});

test("rows that are not ids are ignored", () => {
  const sources = followingSources({
    viewerId: VIEWER,
    connections: [{ requester_id: VIEWER, addressee_id: "x),author_profile_id.not.is.null" }],
    follows: [{ person_id: null, organisation_id: null }, { person_id: "1;drop" }],
  });
  assert.deepEqual(sources, { people: [], organisations: [] });
  assert.equal(followingSourceCount(sources), 0);
});

test("failed or missing reads count as nobody, not as an error here", () => {
  assert.deepEqual(followingSources({ viewerId: VIEWER, connections: null, follows: undefined }), {
    people: [],
    organisations: [],
  });
});

test("the number of ids in one read is capped", () => {
  const many = Array.from({ length: FOLLOWING_SOURCE_CAP.people + 40 }, (_, index) => ({
    person_id: `aaaaaaaa-aaaa-4aaa-8aaa-${index.toString(16).padStart(12, "0")}`,
  }));
  const sources = followingSources({ viewerId: VIEWER, connections: [], follows: many });
  assert.equal(sources.people.length, FOLLOWING_SOURCE_CAP.people);
});

test("at the cap the encoded filter stays well under an 8 KB request line", () => {
  const id = (prefix: string, index: number) => `${prefix}-aaaa-4aaa-8aaa-${index.toString(16).padStart(12, "0")}`;
  const follows = [
    ...Array.from({ length: FOLLOWING_SOURCE_CAP.people }, (_, index) => ({ person_id: id("aaaaaaaa", index) })),
    ...Array.from({ length: FOLLOWING_SOURCE_CAP.organisations }, (_, index) => ({
      organisation_id: id("bbbbbbbb", index),
    })),
  ];
  const filter = followingAuthorFilter(followingSources({ viewerId: VIEWER, connections: [], follows }));
  assert.ok(filter);
  // supabase-js sends `.or(filter)` as `or=(filter)`, form-encoded.
  const encoded = new URLSearchParams({ or: `(${filter})` }).toString();
  assert.ok(encoded.length < 7000, `filter is ${encoded.length} characters`);
});

test("the author filter covers people and organisations, or nothing", () => {
  assert.equal(
    followingAuthorFilter({ people: [A, B], organisations: [ORG] }),
    `author_profile_id.in.(${A},${B}),author_organisation_id.in.(${ORG})`,
  );
  assert.equal(followingAuthorFilter({ people: [A], organisations: [] }), `author_profile_id.in.(${A})`);
  assert.equal(followingAuthorFilter({ people: [], organisations: [ORG] }), `author_organisation_id.in.(${ORG})`);
  assert.equal(followingAuthorFilter({ people: [], organisations: [] }), null);
  assert.equal(followingAuthorFilter({ people: ["not-an-id"], organisations: [] }), null);
});

const LIVE = { id: "5b7c1d2e-3f40-4a51-9b62-7c8d9e0f1a2b", title: "Site engineer" };
const CURATED = { id: "f0000000-0000-4000-8000-000000000001", title: "Senior product designer" };
const FILLER_1 = { id: "f2100000-0000-4000-8000-000000000001", title: "Demonstration role: Welder — Pune" };
const FILLER_2 = { id: "f2100000-0000-4000-8000-000000000002", title: "Demonstration role: Fitter — Chennai" };

test("with the fold on, rails lead with live and curated rows", () => {
  assert.deepEqual(railRows([FILLER_1, LIVE, FILLER_2, CURATED], 3, true), [LIVE, CURATED, FILLER_1]);
});

test("filler still fills a rail that has nothing else, so the fold never empties it", () => {
  assert.deepEqual(railRows([FILLER_1, FILLER_2], 3, true), [FILLER_1, FILLER_2]);
});

test("with the fold off, rails keep the stored order", () => {
  assert.deepEqual(railRows([FILLER_1, LIVE, FILLER_2, CURATED], 3, false), [FILLER_1, LIVE, FILLER_2]);
  assert.deepEqual(railRows([LIVE], 0, true), []);
});
