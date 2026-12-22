import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { anon, databaseAvailable, DENIED_CODES, serviceRole, SKIP_REASON, user, withRollback, type DbError } from "./harness";

/**
 * Operator feature switches (migration 20261214200000_platform_feature_flags.sql):
 * everyone reads, only the service role (operator console) writes.
 */

let available = false;
before(async () => {
  available = await databaseAvailable();
});

async function denied(run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    assert.ok(DENIED_CODES.has((error as DbError).code ?? ""), `unexpected error ${(error as DbError).code}`);
    return;
  }
  assert.fail("expected the database to refuse");
}

describe("platform feature flags", () => {
  it("lets the service role write and everyone read", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      await db.as(serviceRole);
      await db.query(`insert into public.platform_feature_flags (key, enabled) values ('profile-test-switch', false)`);
      await db.as(anon);
      const row = await db.one<{ enabled: boolean }>(`select enabled from public.platform_feature_flags where key = 'profile-test-switch'`);
      assert.equal(row.enabled, false);
    });
  });

  it("refuses writes from anon and signed-in members", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      await db.as(anon);
      await denied(() => db.query(`insert into public.platform_feature_flags (key, enabled) values ('profile-anon', false)`));
    });
    await withRollback(async (db) => {
      const member = await db.createUser();
      await db.as(user(member));
      await denied(() => db.query(`insert into public.platform_feature_flags (key, enabled) values ('profile-member', false)`));
    });
  });

  it("shows the public API whether a switch is on, but not who changed it", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const operator = await db.createUser();
      await db.as(serviceRole);
      await db.query(`insert into public.platform_feature_flags (key, enabled, updated_by) values ('profile-column-check', true, $1)`, [operator]);
      await db.as(anon);
      const row = await db.one<{ key: string; enabled: boolean }>(`select key, enabled from public.platform_feature_flags where key = 'profile-column-check'`);
      assert.equal(row.enabled, true);
      for (const sql of [`select updated_by from public.platform_feature_flags`, `select * from public.platform_feature_flags`]) {
        const result = await db.attempt(sql);
        assert.equal(result.error?.code, "42501", sql);
      }
    });
    await withRollback(async (db) => {
      const member = await db.createUser();
      await db.as(user(member));
      const result = await db.attempt(`select updated_at from public.platform_feature_flags`);
      assert.equal(result.error?.code, "42501");
    });
  });

  it("writes a change and its audit row together, keeping the previous values", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const operator = await db.createUser();
      await db.as(serviceRole);
      await db.query(`insert into public.platform_feature_flags (key, enabled) values ('profile-audit-a', true)`);
      await db.query(
        `select public.console_set_feature_flags(array['profile-audit-a', 'profile-audit-b', 'profile-audit-a'], false, $1, '{"scope":"area","area":"profile"}'::jsonb)`,
        [operator],
      );
      const rows = await db.query<{ key: string; enabled: boolean; updated_by: string }>(
        `select key, enabled, updated_by from public.platform_feature_flags where key like 'profile-audit-%' order by key`,
      );
      assert.deepEqual(rows.map((row) => [row.key, row.enabled, row.updated_by]), [
        ["profile-audit-a", false, operator],
        ["profile-audit-b", false, operator],
      ]);
      const audit = await db.one<{ action: string; actor_id: string; detail: Record<string, unknown> }>(
        `select action, actor_id, detail from public.audit_logs where entity_kind = 'feature_flag' and actor_id = $1 order by created_at desc limit 1`,
        [operator],
      );
      assert.equal(audit.action, "disable_feature");
      assert.deepEqual(audit.detail.keys, ["profile-audit-a", "profile-audit-b"]);
      assert.deepEqual(audit.detail.previous_stored, { "profile-audit-a": true });
      assert.equal(audit.detail.area, "profile");
    });
  });

  it("refuses an empty change and keeps the console function from anon and members", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      await db.as(serviceRole);
      await denied(() => db.query(`select public.console_set_feature_flags(array[]::text[], true, null)`));
    });
    await withRollback(async (db) => {
      await db.as(anon);
      await denied(() => db.query(`select public.console_set_feature_flags(array['profile-anon-rpc'], true, null)`));
    });
    await withRollback(async (db) => {
      const member = await db.createUser();
      await db.as(user(member));
      await denied(() => db.query(`select public.console_set_feature_flags(array['profile-member-rpc'], true, $1)`, [member]));
    });
  });

  it("rejects malformed keys", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      await db.as(serviceRole);
      await denied(() => db.query(`insert into public.platform_feature_flags (key, enabled) values ('Bad Key', false)`));
    });
  });
});
