import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { databaseAvailable, SKIP_REASON, withRollback } from "./harness";

/**
 * The public directories and the signed-in shell depend on these indexes.
 * Migration 20261214190000_directory_indexes.sql.
 */

const REQUIRED = [
  "profiles_directory_name_idx",
  "profiles_availability_name_idx",
  "network_projects_status_name_idx",
  "network_projects_client_idx",
  "network_projects_contractor_idx",
  "job_posts_open_created_idx",
  "gig_posts_open_created_idx",
  "job_applications_profile_created_idx",
  "gig_applications_profile_created_idx",
  "notifications_unread_profile_idx",
  "saved_items_profile_created_idx",
];

let available = false;
before(async () => {
  available = await databaseAvailable();
});

describe("directory indexes", () => {
  it("creates every index the hot loaders need", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    const found = await withRollback(async (db) => {
      const rows = await db.query<{ indexname: string }>(
        `select indexname from pg_indexes where schemaname = 'public' and indexname = any($1::text[])`,
        [REQUIRED],
      );
      return rows.map((row) => row.indexname).sort();
    });
    assert.deepEqual(found, [...REQUIRED].sort());
  });
});
