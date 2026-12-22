import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { databaseAvailable, SKIP_REASON, withRollback } from "./harness";

/**
 * The demonstration seed must not store placeholder links: no stand-in YouTube video and no
 * example.invalid website. Migration 20261215090000_seed_without_placeholder_links.sql.
 */

const COUNTS = `
  select
    (select count(*)::int from public.network_projects where youtube_url like '%dQw4w9WgXcQ%') as project_videos,
    (select count(*)::int from public.organisation_videos where youtube_url like '%dQw4w9WgXcQ%') as organisation_videos,
    (select count(*)::int from public.organisations where website ilike '%example.invalid%') as websites,
    (select count(*)::int from public.organisations
      where id in (select entity_id from public.seed_manifest where entity_kind = 'organisation')) as demo_organisations`;

type Counts = { project_videos: number; organisation_videos: number; websites: number; demo_organisations: number };

let available = false;
before(async () => {
  available = await databaseAvailable();
});

describe("demonstration seed placeholder links", () => {
  it("leaves none behind after the migrations", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    const counts = await withRollback((db) => db.one<Counts>(COUNTS));
    assert.equal(counts.project_videos, 0);
    assert.equal(counts.organisation_videos, 0);
    assert.equal(counts.websites, 0);
  });

  it("does not write them again when the demonstration data is re-seeded", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    const counts = await withRollback(async (db) => {
      await db.query("select public.seed_demo_data()");
      await db.query("select public.seed_identiti_marketplace()");
      await db.query("select public.seed_identiti_network()");
      return db.one<Counts>(COUNTS);
    });
    // The re-seed really ran: the demonstration organisations exist.
    assert.ok(counts.demo_organisations > 0);
    assert.equal(counts.project_videos, 0);
    assert.equal(counts.organisation_videos, 0);
    assert.equal(counts.websites, 0);
  });
});
