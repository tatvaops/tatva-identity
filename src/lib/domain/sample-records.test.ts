import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { isDemoRecordId } from "@/lib/domain/demo";
import {
  BULK_SAMPLE_ID_PREFIXES,
  bulkSampleOnlyFilter,
  DEMO_ID_PREFIXES,
  isBulkSample,
  isBulkSampleId,
  partitionSamples,
  SAMPLE_FOLD_FEATURE,
  sampleFoldDetail,
  seedIdExclusionFilters,
  seedIdOnlyFilter,
} from "@/lib/domain/sample-records";

const supabaseDir = fileURLToPath(new URL("../../../supabase/", import.meta.url));

function sqlFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sqlFiles(path);
    return name.endsWith(".sql") ? [path] : [];
  });
}

describe("isBulkSampleId", () => {
  it("recognises every id shape the network seed writes", () => {
    for (const id of [
      "b2100000-0000-4000-8000-00000000001e",
      "b2200000-0000-4000-8000-000000000001",
      "c2100000-0000-4000-8000-000000000028",
      "f2100000-0000-4000-8000-00000000001e",
      "a2100000-0000-4000-8000-000000000001",
      "d2100000-0000-4000-8000-00000000000c",
      "d2200000-0000-4000-8000-000000000030",
      "E2100000-0000-4000-8000-00000000000A",
    ]) {
      assert.equal(isBulkSampleId(id), true, id);
      assert.equal(isDemoRecordId(id), true, `bulk ids are demo ids too: ${id}`);
    }
  });

  it("leaves curated demonstration ids and live ids alone", () => {
    for (const id of [
      "a0000000-0000-4000-8000-000000000011", // Aditi Menon
      "b0000000-0000-4000-8000-000000000007", // Aurum Habitat
      "b0000000-0000-4000-8000-000000000008", // Nandi Surfaces
      "aa000000-0000-4000-8000-000000000004",
      "bb000000-0000-4000-8000-000000000001",
      "d1000000-0000-4000-8000-000000000001",
      "f0000000-0000-4000-8000-000000000005",
      "",
      "b2100000",
    ]) {
      assert.equal(isBulkSampleId(id), false, id);
    }
    assert.equal(isBulkSampleId(null), false);
    assert.equal(isBulkSampleId(undefined), false);
    for (let i = 0; i < 2000; i += 1) assert.equal(isBulkSampleId(randomUUID()), false);
  });
});

describe("isBulkSample", () => {
  it("folds bulk filler rows from every board", () => {
    assert.equal(isBulkSample({ id: "f2100000-0000-4000-8000-000000000003", title: "Demonstration role: Project manager — Hyderabad" }), true);
    // A later copy fix may drop the prefix from the title; the id still decides.
    assert.equal(isBulkSample({ id: "a2100000-0000-4000-8000-000000000002", title: "Interiors crew — Chennai" }), true);
    assert.equal(isBulkSample({ id: "e2100000-0000-4000-8000-000000000001", body: "Demonstration network post. Fictional update 1 about demonstration project 1 in Bengaluru." }), true);
  });

  it("keeps curated demonstration records and live records inline", () => {
    assert.equal(isBulkSample({ id: "b0000000-0000-4000-8000-000000000007", name: "Aurum Habitat", slug: "aurum-habitat" }), false);
    assert.equal(isBulkSample({ id: "b0000000-0000-4000-8000-000000000008", name: "Nandi Surfaces" }), false);
    assert.equal(isBulkSample({ id: "a0000000-0000-4000-8000-000000000011", name: "Aditi Menon" }), false);
    assert.equal(isBulkSample({ id: "f0000000-0000-4000-8000-000000000001", title: "Senior product designer" }), false);
  });

  it("never folds a live record, whatever it is called", () => {
    assert.equal(isBulkSample({ id: randomUUID(), title: "Demonstration role: Site engineer — Pune" }), false);
    assert.equal(isBulkSample({ id: randomUUID(), slug: "demo-net-company-31" }), false);
  });

  it("falls back to the seed's exact wording when no id is given", () => {
    assert.equal(isBulkSample({ title: "Demonstration role: Site engineer — Pune" }), true);
    assert.equal(isBulkSample({ title: "Demonstration gig: MEP crew — Mumbai" }), true);
    assert.equal(isBulkSample({ name: "Demonstration studio 4 — Mumbai" }), true);
    assert.equal(isBulkSample({ name: "Demonstration materials 17 — Interiors" }), true);
    assert.equal(isBulkSample({ name: "Demonstration contractor 31 — Pune" }), true);
    assert.equal(isBulkSample({ title: "Demonstration journal 3 — Hyderabad" }), true);
    assert.equal(isBulkSample({ name: "Demonstration project 12 — Pune Interiors" }), true);
    assert.equal(isBulkSample({ title: "Demonstration week 2" }), true);
    assert.equal(isBulkSample({ slug: "demo-net-service-2" }), true);
    assert.equal(isBulkSample({ title: "Night welding crew" }), false);
    assert.equal(isBulkSample({ title: "Demonstration of a facade mock-up" }), false);
    assert.equal(isBulkSample({}), false);
    assert.equal(isBulkSample(null), false);
  });
});

describe("partitionSamples", () => {
  const rows = [
    { id: "f2100000-0000-4000-8000-000000000001", title: "Demonstration role: Site engineer — Bengaluru" },
    { id: "f0000000-0000-4000-8000-000000000001", title: "Senior product designer" },
    { id: "11111111-2222-4333-8444-555555555555", title: "Live opening" },
    { id: "f2100000-0000-4000-8000-000000000002", title: "Demonstration role: Interior designer — Chennai" },
  ];

  it("puts live and curated rows first and keeps each group's order", () => {
    const { primary, samples } = partitionSamples(rows);
    assert.deepEqual(primary.map((row) => row.title), ["Senior product designer", "Live opening"]);
    assert.deepEqual(samples.map((row) => row.id), ["f2100000-0000-4000-8000-000000000001", "f2100000-0000-4000-8000-000000000002"]);
  });

  it("leaves the list as it was when the switch is off", () => {
    const { primary, samples } = partitionSamples(rows, { enabled: false });
    assert.deepEqual(primary, rows);
    assert.notEqual(primary, rows);
    assert.deepEqual(samples, []);
  });

  it("reads rows that keep their id under another name", () => {
    const cards = rows.map((row) => ({ key: row.id, heading: row.title }));
    const { samples } = partitionSamples(cards, { candidate: (card) => ({ id: card.key, title: card.heading }) });
    assert.equal(samples.length, 2);
  });
});

describe("sampleFoldDetail", () => {
  it("describes the folded rows honestly", () => {
    assert.equal(sampleFoldDetail(30, "job"), "30 fictional jobs that show how IDENTITI works");
    assert.equal(sampleFoldDetail(1, "jobs"), "1 fictional job that shows how IDENTITI works");
    assert.equal(sampleFoldDetail(12, "site journal"), "12 fictional site journals that show how IDENTITI works");
  });

  it("exports the switch key", () => {
    assert.equal(SAMPLE_FOLD_FEATURE, "discovery-sample-fold");
  });
});

describe("seeded id ranges", () => {
  it("knows every demonstration id prefix any seed writes", () => {
    const seen = new Set<string>();
    for (const file of sqlFiles(supabaseDir)) {
      for (const match of readFileSync(file, "utf8").matchAll(/([0-9a-fA-F]{8})-0000-4000-8000-/g)) {
        seen.add(match[1].toLowerCase());
      }
    }
    assert.ok(seen.size > 0, "expected seeded ids under supabase/");
    for (const prefix of seen) {
      assert.ok(DEMO_ID_PREFIXES.includes(prefix), `add ${prefix} to DEMO_ID_PREFIXES so live counts leave it out`);
    }
  });

  it("splits bulk prefixes from curated ones", () => {
    assert.deepEqual(
      [...BULK_SAMPLE_ID_PREFIXES].sort(),
      ["a2100000", "b2100000", "b2200000", "c2100000", "d2100000", "d2200000", "e2100000", "f2100000"],
    );
    for (const prefix of DEMO_ID_PREFIXES) {
      assert.equal(isDemoRecordId(`${prefix}-0000-4000-8000-000000000001`), true, prefix);
    }
  });

  it("builds PostgREST range filters instead of uuid LIKE", () => {
    const filters = seedIdExclusionFilters();
    assert.equal(filters.length, DEMO_ID_PREFIXES.length);
    assert.equal(filters[0], "id.lt.a0000000-0000-4000-8000-000000000000,id.gt.a0000000-0000-4000-8000-000000ffffff");
    assert.deepEqual(seedIdExclusionFilters("project_id", ["c2100000"]), [
      "project_id.lt.c2100000-0000-4000-8000-000000000000,project_id.gt.c2100000-0000-4000-8000-000000ffffff",
    ]);
    const only = bulkSampleOnlyFilter();
    assert.equal(only.split("and(").length - 1, BULK_SAMPLE_ID_PREFIXES.length);
    assert.match(only, /^and\(id\.gte\.a2100000-0000-4000-8000-000000000000,id\.lte\.a2100000-0000-4000-8000-000000ffffff\)/);
    const anyDemo = seedIdOnlyFilter();
    assert.equal(anyDemo.split("and(").length - 1, DEMO_ID_PREFIXES.length);
    assert.match(anyDemo, /^and\(id\.gte\.a0000000-0000-4000-8000-000000000000,id\.lte\.a0000000-0000-4000-8000-000000ffffff\),and\(/);
    assert.throws(() => seedIdExclusionFilters("id);drop"), /Unsupported column/);
  });

  it("puts every seeded id inside its prefix range and no live id", () => {
    const inRange = (id: string) =>
      DEMO_ID_PREFIXES.some((prefix) => id >= `${prefix}-0000-4000-8000-000000000000` && id <= `${prefix}-0000-4000-8000-000000ffffff`);
    assert.equal(inRange("b2100000-0000-4000-8000-00000000002d"), true);
    assert.equal(inRange("a0000000-0000-4000-8000-000000000084"), true);
    for (let i = 0; i < 2000; i += 1) assert.equal(inRange(randomUUID()), false);
  });
});
