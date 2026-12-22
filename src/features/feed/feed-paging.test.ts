import assert from "node:assert/strict";
import { test } from "node:test";
import { feedHasMore, feedPageAllHidden, feedPageBeyondTotal, feedPastEnd } from "./feed-paging";

test("with an exact total, another page exists only while rows remain", () => {
  assert.equal(feedHasMore({ page: 1, pageSize: 20, total: 45, rowCount: 20 }), true);
  assert.equal(feedHasMore({ page: 2, pageSize: 20, total: 45, rowCount: 20 }), true);
  assert.equal(feedHasMore({ page: 3, pageSize: 20, total: 45, rowCount: 5 }), false);
});

test("a total that is an exact multiple of the page size does not offer an empty page", () => {
  assert.equal(feedHasMore({ page: 1, pageSize: 20, total: 20, rowCount: 20 }), false);
  assert.equal(feedHasMore({ page: 2, pageSize: 20, total: 40, rowCount: 20 }), false);
});

test("a page thinned by blocked or muted authors still offers the next page", () => {
  assert.equal(feedHasMore({ page: 1, pageSize: 20, total: 60, rowCount: 17 }), true);
  assert.equal(feedHasMore({ page: 1, pageSize: 20, total: 60, rowCount: 0 }), true);
});

test("without a total the row count decides", () => {
  assert.equal(feedHasMore({ page: 1, pageSize: 20, rowCount: 20 }), true);
  assert.equal(feedHasMore({ page: 1, pageSize: 20, total: null, rowCount: 12 }), false);
  assert.equal(feedHasMore({ page: 1, pageSize: 20, total: Number.NaN, rowCount: 20 }), true);
});

test("a page that starts at or after the last post is beyond the total", () => {
  assert.equal(feedPageBeyondTotal({ page: 99, pageSize: 20, total: 45 }), true);
  assert.equal(feedPageBeyondTotal({ page: 3, pageSize: 20, total: 40 }), true);
  assert.equal(feedPageBeyondTotal({ page: 3, pageSize: 20, total: 41 }), false);
  assert.equal(feedPageBeyondTotal({ page: 2, pageSize: 20, total: 0 }), true);
  // Page 1 is never "beyond", and an unknown total proves nothing.
  assert.equal(feedPageBeyondTotal({ page: 1, pageSize: 20, total: 0 }), false);
  assert.equal(feedPageBeyondTotal({ page: 5, pageSize: 20 }), false);
  assert.equal(feedPageBeyondTotal({ page: 5, pageSize: 20, total: null }), false);
});

test("only an empty page after the first is past the end", () => {
  assert.equal(feedPastEnd({ page: 1, pageSize: 20, rowCount: 0 }), false);
  assert.equal(feedPastEnd({ page: 2, pageSize: 20, rowCount: 0 }), true);
  assert.equal(feedPastEnd({ page: 2, pageSize: 20, rowCount: 3 }), false);
});

test("a page emptied by blocked or muted authors is not the end while posts remain", () => {
  assert.equal(feedPastEnd({ page: 2, pageSize: 20, rowCount: 0, total: 60 }), false);
  assert.equal(feedPastEnd({ page: 2, pageSize: 20, rowCount: 0, total: 21 }), false);
  assert.equal(feedPastEnd({ page: 2, pageSize: 20, rowCount: 0, total: 20 }), true);
});

test("posts exist but none may be shown: say so, not 'no posts yet'", () => {
  assert.equal(feedPageAllHidden({ page: 1, pageSize: 20, rowCount: 0, total: 5 }), true);
  assert.equal(feedPageAllHidden({ page: 2, pageSize: 20, rowCount: 0, total: 60 }), true);
  assert.equal(feedPageAllHidden({ page: 1, pageSize: 20, rowCount: 0, total: 0 }), false);
  assert.equal(feedPageAllHidden({ page: 9, pageSize: 20, rowCount: 0, total: 60 }), false);
  assert.equal(feedPageAllHidden({ page: 1, pageSize: 20, rowCount: 3, total: 60 }), false);
  assert.equal(feedPageAllHidden({ page: 1, pageSize: 20, rowCount: 0 }), false);
});
