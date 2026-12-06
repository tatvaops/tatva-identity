import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { isDemoRecordId } from "../../src/lib/domain/demo";
import { databaseAvailable, SKIP_REASON, withRollback } from "./harness";

/**
 * The UI labels demo records by their fixed seed ids (src/lib/domain/demo.ts).
 * Every seeded record of a kind that is shown on its own must follow that
 * convention, or it would appear unlabelled next to live records.
 */

const LABELLED_KINDS = ["profile", "organisation", "project", "job", "gig", "post"];

let available = false;
before(async () => {
  available = await databaseAvailable();
});

describe("demo record ids", () => {
  it("every seeded person, organisation, project, job, gig and post is recognisable as demo", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const rows = await db.query<{ entity_kind: string; entity_id: string }>(
        `select entity_kind, entity_id::text from public.seed_manifest where entity_kind = any($1)`,
        [LABELLED_KINDS],
      );
      assert.ok(rows.length > 0, "the demo seed should be present");
      const unlabelled = rows.filter((row) => !isDemoRecordId(row.entity_id));
      assert.deepEqual(unlabelled, []);
    });
  });

  it("no live (non-seed) record looks like a demo one", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const rows = await db.query<{ id: string }>(
        `select id::text from public.profiles where id not in (select entity_id from public.seed_manifest)
         union all select id::text from public.organisations where id not in (select entity_id from public.seed_manifest)`,
      );
      assert.deepEqual(rows.filter((row) => isDemoRecordId(row.id)), []);
    });
  });
});
