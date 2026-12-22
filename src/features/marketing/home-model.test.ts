import assert from "node:assert/strict";
import { test } from "node:test";
import {
  HOME_COUNT_MIN,
  NO_COUNTS,
  TRADE_RAIL,
  heroStats,
  hireHref,
  homeCount,
  homeCountText,
  interleave,
  liveFirst,
  orderShowcaseProjects,
  recordRank,
} from "./home-model";

const LIVE = "5f0c7a52-1d4e-4c2b-9a77-0f6b1e2d3c4a";
const LIVE_2 = "7b1d8e63-2e5f-4d3c-8b88-1a7c2f3e4d5b";
const CURATED = "c0000000-0000-4000-8000-000000000003";
const CURATED_2 = "c0000000-0000-4000-8000-000000000004";
const BULK = "c2100000-0000-4000-8000-00000000001e";

test("homeCount prints nothing for an unknown, broken or small count", () => {
  assert.equal(homeCount(null), null);
  assert.equal(homeCount(undefined), null);
  assert.equal(homeCount(Number.NaN), null);
  assert.equal(homeCount(0), null);
  assert.equal(homeCount(HOME_COUNT_MIN - 1), null);
  assert.equal(homeCount(HOME_COUNT_MIN), HOME_COUNT_MIN);
  assert.equal(homeCount(130.9), 130);
  assert.equal(homeCount(3, 1), 3);
  assert.equal(homeCount(0, 0), null);
  assert.equal(homeCountText(123456), "1,23,456");
  assert.equal(homeCountText(12), null);
});

test("hero stats appear only for live counts at or above the threshold", () => {
  assert.deepEqual(heroStats(NO_COUNTS), []);
  assert.deepEqual(
    heroStats({ ...NO_COUNTS, professionals: 8, gigWorkers: 5, serviceBrands: 32, productBrands: 46, projects: 24 }),
    [
      { key: "serviceBrands", label: "Service brands", href: "/service-brands", value: 32, text: "32" },
      { key: "productBrands", label: "Product brands", href: "/product-brands", value: 46, text: "46" },
    ],
  );
  // Each figure links to the directory that lists exactly those records.
  assert.deepEqual(
    heroStats({ ...NO_COUNTS, serviceBrands: 300 }).map((stat) => [stat.label, stat.href]),
    [["Service brands", "/service-brands"]],
  );
  assert.deepEqual(
    heroStats({ ...NO_COUNTS, professionals: 1200, gigWorkers: 25, projects: 40 }).map((stat) => [stat.key, stat.text]),
    [
      ["professionals", "1,200"],
      ["gigWorkers", "25"],
      ["projects", "40"],
    ],
  );
});

test("records rank live, then curated demonstration, then filler", () => {
  assert.equal(recordRank(LIVE), 0);
  assert.equal(recordRank(CURATED), 1);
  assert.equal(recordRank(BULK), 2);
  assert.equal(recordRank(null), 0);
  assert.deepEqual(
    liveFirst([{ id: BULK }, { id: CURATED }, { id: LIVE }, { id: CURATED_2 }, { id: LIVE_2 }]).map((row) => row.id),
    [LIVE, LIVE_2, CURATED, CURATED_2, BULK],
  );
});

test("the proof shelf keeps covered projects once each, live verified work first", () => {
  const project = (id: string, verified: boolean, cover: string | null) => ({ id, verified, coverImageUrl: cover });
  const featured = [project(CURATED, false, "a.jpg"), project(LIVE, false, "b.jpg"), project(BULK, false, "c.jpg")];
  const page = [project(LIVE, false, "b.jpg"), project(LIVE_2, true, "d.jpg"), project(CURATED_2, false, null), project(CURATED_2, false, "  ")];
  assert.deepEqual(
    orderShowcaseProjects([featured, page], 6).map((item) => item.id),
    [LIVE_2, LIVE, CURATED, BULK],
  );
  assert.deepEqual(
    orderShowcaseProjects([featured, page], 2).map((item) => item.id),
    [LIVE_2, LIVE],
  );
  assert.deepEqual(orderShowcaseProjects([], 6), []);
  assert.deepEqual(orderShowcaseProjects([featured], -1), []);
});

test("interleave alternates two lists and keeps the rest of the longer one", () => {
  assert.deepEqual(interleave([1, 2, 3], ["a"]), [1, "a", 2, 3]);
  assert.deepEqual(interleave([], ["a", "b"]), ["a", "b"]);
  assert.deepEqual(interleave([], []), []);
});

test("the trade rail links only to the directories' own filters", () => {
  assert.equal(TRADE_RAIL.length, 8);
  for (const trade of TRADE_RAIL) {
    assert.match(trade.href, /^\/(gig-workers|professionals)\?(skill|q)=[A-Za-z%0-9]+$/);
  }
  assert.equal(hireHref(true), "/hire");
  assert.equal(hireHref(false), "/professionals");
});
