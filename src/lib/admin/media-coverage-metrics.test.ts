import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { sanitizeJournalSearchTerm } from "@/lib/domain/site-journal";
import {
  MEDIA_SAMPLE_MAX,
  MISSING_LIST_LIMIT,
  clampSampleSize,
  coveragePercent,
  formatCoverage,
  hasMedia,
  journalAdminHref,
  journalAdminSearchTerm,
  isAllowedStorageUrl,
  classifyHeadStatus,
  headlineCoverage,
  mapWithConcurrency,
  missingPage,
  missingSlots,
  parsePageParam,
  rankMissing,
  readWasTruncated,
  recentMissing,
  selectMediaSample,
  summariseCoverage,
  type CoverageRecord,
  type MediaCandidate,
} from "./media-coverage-metrics";

const BASE = "https://abcproject.supabase.co";
const resolve = (path: string) =>
  path.startsWith("http") ? path : `${BASE}/storage/v1/object/public/identity-public/${path}`;

function record(overrides: Partial<CoverageRecord> & { id: string }): CoverageRecord {
  return { primary: null, secondary: null, demo: false, createdAt: "2026-01-01T00:00:00Z", ...overrides };
}

describe("hasMedia", () => {
  it("treats null, empty and whitespace as missing", () => {
    assert.equal(hasMedia(null), false);
    assert.equal(hasMedia(undefined), false);
    assert.equal(hasMedia(""), false);
    assert.equal(hasMedia("   "), false);
    assert.equal(hasMedia("avatars/a.jpg"), true);
  });
});

describe("coveragePercent", () => {
  it("rounds to a whole number", () => {
    assert.equal(coveragePercent(1, 3), 33);
    assert.equal(coveragePercent(2, 3), 67);
    assert.equal(coveragePercent(3, 3), 100);
    assert.equal(coveragePercent(0, 3), 0);
  });
  it("returns null instead of inventing 0% for an empty set", () => {
    assert.equal(coveragePercent(0, 0), null);
    assert.equal(coveragePercent(1, Number.NaN), null);
  });
  it("never leaves 0..100", () => {
    assert.equal(coveragePercent(9, 3), 100);
    assert.equal(coveragePercent(-2, 3), 0);
  });
  it("formats text beside the bar", () => {
    assert.equal(formatCoverage(1, 4), "1 of 4 (25%)");
    assert.equal(formatCoverage(0, 0), "No records");
  });
});

describe("summariseCoverage", () => {
  const rows = [
    record({ id: "1", primary: "a.jpg", secondary: "c.jpg" }),
    record({ id: "2", primary: "a.jpg" }),
    record({ id: "3", secondary: " " }),
    record({ id: "4", primary: "d.jpg", demo: true }),
    record({ id: "5", demo: true }),
  ];
  it("splits real and demonstration records", () => {
    const summary = summariseCoverage(rows, { hasSecondarySlot: true });
    assert.deepEqual(
      { total: summary.total, withPrimary: summary.withPrimary, withSecondary: summary.withSecondary, withNone: summary.withNone },
      { total: 5, withPrimary: 3, withSecondary: 1, withNone: 2 },
    );
    assert.deepEqual(summary.real, { total: 3, withPrimary: 2, withSecondary: 1, withNone: 1 });
    assert.deepEqual(summary.demo, { total: 2, withPrimary: 1, withSecondary: 0, withNone: 1 });
  });
  it("ignores the second slot when the entity has none", () => {
    const summary = summariseCoverage(rows, { hasSecondarySlot: false });
    assert.equal(summary.withSecondary, 0);
    assert.equal(summary.withNone, 2);
  });
  it("handles no records", () => {
    assert.equal(summariseCoverage([], { hasSecondarySlot: true }).total, 0);
  });
});

describe("recentMissing", () => {
  it("lists only records missing a slot, main image first, then newest first", () => {
    const rows = [
      record({ id: "old", createdAt: "2026-01-01T00:00:00Z" }),
      record({ id: "full", primary: "a", secondary: "b", createdAt: "2026-03-01T00:00:00Z" }),
      record({ id: "new", primary: "a", createdAt: "2026-02-01T00:00:00Z" }),
      record({ id: "undated", createdAt: null }),
    ];
    assert.deepEqual(
      recentMissing(rows, { hasSecondarySlot: true }).map((row) => row.id),
      ["old", "undated", "new"],
    );
    assert.deepEqual(
      recentMissing(rows, { hasSecondarySlot: false }).map((row) => row.id),
      ["old", "undated"],
    );
  });
  it("is capped at 50 even when a larger limit is asked for", () => {
    const rows = Array.from({ length: 80 }, (_, index) => record({ id: String(index) }));
    assert.equal(recentMissing(rows, { hasSecondarySlot: true }).length, MISSING_LIST_LIMIT);
    assert.equal(recentMissing(rows, { hasSecondarySlot: true, limit: 500 }).length, MISSING_LIST_LIMIT);
    assert.equal(recentMissing(rows, { hasSecondarySlot: true, limit: 3 }).length, 3);
  });
  it("reports which slot is missing", () => {
    assert.deepEqual(missingSlots(record({ id: "x", primary: "a" }), { hasSecondarySlot: true }), { primary: false, secondary: true });
    assert.deepEqual(missingSlots(record({ id: "x" }), { hasSecondarySlot: false }), { primary: true, secondary: false });
  });
});

describe("isAllowedStorageUrl", () => {
  it("allows only the project's own public storage path", () => {
    assert.equal(isAllowedStorageUrl(`${BASE}/storage/v1/object/public/identity-public/a/b.jpg`, BASE), true);
    assert.equal(isAllowedStorageUrl(`${BASE}/storage/v1/object/public/identity-public/a/b.jpg`, `${BASE}/`), true);
  });
  it("refuses other hosts, look-alikes and sub-domains", () => {
    for (const url of [
      "https://images.unsplash.com/photo-1?w=200",
      "https://abcproject.supabase.co.evil.example/storage/v1/object/public/x/a.jpg",
      "https://evil.abcproject.supabase.co/storage/v1/object/public/x/a.jpg",
      "https://other.supabase.co/storage/v1/object/public/x/a.jpg",
      "https://169.254.169.254/storage/v1/object/public/x/a.jpg",
      "https://localhost/storage/v1/object/public/x/a.jpg",
    ]) {
      assert.equal(isAllowedStorageUrl(url, BASE), false, url);
    }
  });
  it("refuses other schemes, ports, credentials and paths", () => {
    for (const url of [
      "http://abcproject.supabase.co/storage/v1/object/public/x/a.jpg",
      "https://abcproject.supabase.co:8443/storage/v1/object/public/x/a.jpg",
      "https://user:pass@abcproject.supabase.co/storage/v1/object/public/x/a.jpg",
      "https://abcproject.supabase.co@evil.example/storage/v1/object/public/x/a.jpg",
      "https://abcproject.supabase.co/rest/v1/profiles",
      "https://abcproject.supabase.co/storage/v1/object/public/../../../rest/v1/profiles",
      "https://abcproject.supabase.co/storage/v1/object/public/",
      "file:///etc/passwd",
      "not a url",
      "",
    ]) {
      assert.equal(isAllowedStorageUrl(url, BASE), false, url);
    }
  });
  it("fails closed without a configured project", () => {
    assert.equal(isAllowedStorageUrl(`${BASE}/storage/v1/object/public/x/a.jpg`, null), false);
    assert.equal(isAllowedStorageUrl(`${BASE}/storage/v1/object/public/x/a.jpg`, "http://abcproject.supabase.co"), false);
    assert.equal(isAllowedStorageUrl(null, BASE), false);
  });
});

describe("selectMediaSample", () => {
  function candidate(path: string | null, recordedAt: string | null, label = "Row"): MediaCandidate {
    return { path, slot: "Photo", label, entity: "People", adminHref: "/admin/people/1", recordedAt };
  }
  it("keeps own-storage paths newest first and counts the rest", () => {
    const result = selectMediaSample(
      [
        candidate("old.jpg", "2026-01-01T00:00:00Z"),
        candidate("https://images.unsplash.com/photo-1", "2026-05-01T00:00:00Z"),
        candidate("new.jpg", "2026-04-01T00:00:00Z"),
        candidate("  ", "2026-06-01T00:00:00Z"),
        candidate(null, "2026-06-01T00:00:00Z"),
      ],
      { resolve, supabaseBaseUrl: BASE },
    );
    assert.deepEqual(result.sample.map((item) => item.path), ["new.jpg", "old.jpg"]);
    assert.equal(result.external, 1);
    assert.equal(result.unresolved, 0);
    assert.equal(result.notSampled, 0);
    assert.ok(result.sample.every((item) => isAllowedStorageUrl(item.url, BASE)));
  });
  it("never exceeds 60 and reports what was left out", () => {
    const many = Array.from({ length: 75 }, (_, index) => candidate(`p${index}.jpg`, `2026-01-01T00:00:${String(index % 60).padStart(2, "0")}Z`));
    const result = selectMediaSample(many, { resolve, supabaseBaseUrl: BASE, max: 500 });
    assert.equal(result.sample.length, MEDIA_SAMPLE_MAX);
    assert.equal(result.notSampled, 15);
    assert.equal(selectMediaSample(many, { resolve, supabaseBaseUrl: BASE, max: 5 }).sample.length, 5);
  });
  it("checks a shared image once", () => {
    const result = selectMediaSample([candidate("same.jpg", null, "A"), candidate("same.jpg", null, "B")], {
      resolve,
      supabaseBaseUrl: BASE,
    });
    assert.equal(result.sample.length, 1);
  });
  it("samples nothing when URLs cannot be resolved or the project is unknown", () => {
    assert.deepEqual(
      selectMediaSample([candidate("a.jpg", null)], { resolve: () => null, supabaseBaseUrl: BASE }),
      { sample: [], notSampled: 0, external: 0, unresolved: 1 },
    );
    assert.equal(selectMediaSample([candidate("a.jpg", null)], { resolve, supabaseBaseUrl: null }).sample.length, 0);
  });
  it("clamps the sample size", () => {
    assert.equal(clampSampleSize(undefined), 60);
    assert.equal(clampSampleSize(1000), 60);
    assert.equal(clampSampleSize(-4), 0);
    assert.equal(clampSampleSize(12.9), 12);
  });
});

describe("rankMissing and missingPage", () => {
  const day = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * 86_400_000).toISOString();
  // 300 newer records lacking only a cover, 40 older ones with no photo at all, 60 complete.
  const rows = [
    ...Array.from({ length: 300 }, (_, i) => record({ id: `cover-${i}`, primary: "a", createdAt: day(100 + i) })),
    ...Array.from({ length: 40 }, (_, i) => record({ id: `nophoto-${i}`, createdAt: day(i) })),
    ...Array.from({ length: 60 }, (_, i) => record({ id: `full-${i}`, primary: "a", secondary: "b", createdAt: day(500 + i) })),
  ];
  it("puts records with no main image ahead of newer cover-only gaps", () => {
    const first = missingPage(rows, { hasSecondarySlot: true });
    assert.equal(first.total, 340);
    assert.equal(first.missingPrimary, 40);
    assert.equal(first.pages, 7);
    assert.equal(first.from, 1);
    assert.equal(first.rows.length, MISSING_LIST_LIMIT);
    assert.deepEqual(first.rows.slice(0, 40).map((row) => row.id.split("-")[0]), Array(40).fill("nophoto"));
    assert.equal(first.rows[0].id, "nophoto-39");
    assert.equal(first.rows[40].id, "cover-299");
  });
  it("pages through every missing record exactly once", () => {
    const seen = new Set<string>();
    for (let page = 1; page <= 7; page += 1) {
      for (const row of missingPage(rows, { hasSecondarySlot: true, page }).rows) seen.add(row.id);
    }
    assert.equal(seen.size, 340);
    assert.equal(missingPage(rows, { hasSecondarySlot: true, page: 7 }).rows.length, 40);
    assert.equal(missingPage(rows, { hasSecondarySlot: true, page: 7 }).from, 301);
  });
  it("clamps pages that do not exist", () => {
    assert.equal(missingPage(rows, { hasSecondarySlot: true, page: 99 }).page, 7);
    assert.equal(missingPage(rows, { hasSecondarySlot: true, page: -3 }).page, 1);
    assert.equal(missingPage(rows, { hasSecondarySlot: true, page: Number.NaN }).page, 1);
    const empty = missingPage([], { hasSecondarySlot: true, page: 4 });
    assert.deepEqual([empty.page, empty.pages, empty.total, empty.from], [1, 1, 0, 0]);
  });
  it("ranks without the second slot too", () => {
    assert.equal(rankMissing(rows, { hasSecondarySlot: false }).length, 40);
  });
  it("reads the page param defensively", () => {
    assert.equal(parsePageParam("3"), 3);
    assert.equal(parsePageParam("0"), 1);
    assert.equal(parsePageParam("-2"), 1);
    assert.equal(parsePageParam("2.5"), 1);
    assert.equal(parsePageParam("abc"), 1);
    assert.equal(parsePageParam("99999999999"), 1);
    assert.equal(parsePageParam(undefined), 1);
  });
});

describe("headlineCoverage", () => {
  it("leads with real records so demonstration rows cannot inflate the tile", () => {
    const summary = summariseCoverage(
      [
        ...Array.from({ length: 36 }, (_, i) => record({ id: `d${i}`, primary: "a", demo: true })),
        ...Array.from({ length: 10 }, (_, i) => record({ id: `r${i}` })),
      ],
      { hasSecondarySlot: true },
    );
    assert.equal(coveragePercent(summary.withPrimary, summary.total), 78);
    const headline = headlineCoverage(summary);
    assert.equal(headline.basis, "real");
    assert.equal(headline.demoExcluded, 36);
    assert.equal(coveragePercent(headline.counts.withPrimary, headline.counts.total), 0);
  });
  it("labels a demonstration-only type and an empty one", () => {
    const demoOnly = headlineCoverage(summariseCoverage([record({ id: "d", primary: "a", demo: true })], { hasSecondarySlot: false }));
    assert.deepEqual([demoOnly.basis, demoOnly.counts.total, demoOnly.demoExcluded], ["demonstration", 1, 0]);
    assert.equal(headlineCoverage(summariseCoverage([], { hasSecondarySlot: false })).basis, "none");
  });
});

describe("classifyHeadStatus", () => {
  it("calls only a 4xx broken", () => {
    assert.equal(classifyHeadStatus(200), "ok");
    assert.equal(classifyHeadStatus(206), "ok");
    assert.equal(classifyHeadStatus(400), "broken");
    assert.equal(classifyHeadStatus(404), "broken");
  });
  it("treats no answer, redirects and server errors as inconclusive", () => {
    assert.equal(classifyHeadStatus(null), "inconclusive");
    assert.equal(classifyHeadStatus(302), "inconclusive");
    assert.equal(classifyHeadStatus(500), "inconclusive");
    assert.equal(classifyHeadStatus(503), "inconclusive");
    assert.equal(classifyHeadStatus(Number.NaN), "inconclusive");
  });
});

describe("readWasTruncated", () => {
  it("compares against an exact count when there is one", () => {
    assert.equal(readWasTruncated({ rowsRead: 5000, exactCount: 7000, maxRows: 5000, lastPageFull: true }), true);
    assert.equal(readWasTruncated({ rowsRead: 5000, exactCount: 5000, maxRows: 5000, lastPageFull: true }), false);
    assert.equal(readWasTruncated({ rowsRead: 12, exactCount: 12, maxRows: 5000, lastPageFull: false }), false);
  });
  it("assumes a cut-off read when the cap was filled and no count is known", () => {
    assert.equal(readWasTruncated({ rowsRead: 5000, exactCount: null, maxRows: 5000, lastPageFull: true }), true);
    assert.equal(readWasTruncated({ rowsRead: 4200, exactCount: null, maxRows: 5000, lastPageFull: false }), false);
  });
});

describe("mapWithConcurrency", () => {
  it("keeps order and never runs more than the limit at once", async () => {
    let active = 0;
    let peak = 0;
    const out = await mapWithConcurrency(Array.from({ length: 30 }, (_, index) => index), 8, async (value) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((done) => setTimeout(done, 2));
      active -= 1;
      return value * 2;
    });
    assert.deepEqual(out, Array.from({ length: 30 }, (_, index) => index * 2));
    assert.ok(peak <= 8, `peak ${peak}`);
    assert.ok(peak > 1);
  });
  it("handles an empty list", async () => {
    assert.deepEqual(await mapWithConcurrency([], 8, async () => 1), []);
  });
});

describe("journalAdminSearchTerm", () => {
  const titles = [
    "Demonstration journal 8 \u2014 Ahmedabad",
    "Slab pour, level 3: curing & de-shuttering",
    "Mason's day  on  site",
    "\u0938\u093e\u0907\u091f \u0921\u093e\u092f\u0930\u0940 week 12",
    "Plain title",
    "x".repeat(140) + " \u2014 tail",
  ];

  it("survives the admin search cleaning unchanged and is part of the title", () => {
    for (const title of titles) {
      const term = journalAdminSearchTerm(title);
      assert.ok(term.length > 0, title);
      assert.equal(sanitizeJournalSearchTerm(term), term, title);
      assert.ok(title.toLowerCase().includes(term.toLowerCase()), title);
    }
  });

  it("picks the longest surviving run", () => {
    assert.equal(journalAdminSearchTerm("Demonstration journal 8 \u2014 Ahmedabad"), "Demonstration journal 8");
    assert.equal(journalAdminSearchTerm("Plain title"), "Plain title");
  });

  it("links without a search when no part of the title can be searched", () => {
    assert.equal(journalAdminSearchTerm("\u0938\u093e\u0907\u091f \u0921\u093e\u092f\u0930\u0940"), "");
    assert.equal(journalAdminSearchTerm(null), "");
    assert.equal(journalAdminHref("\u2014"), "/admin/site-journals?status=published");
    assert.equal(journalAdminHref("Demonstration journal 8 \u2014 Ahmedabad"), "/admin/site-journals?status=published&q=Demonstration%20journal%208");
  });
});
