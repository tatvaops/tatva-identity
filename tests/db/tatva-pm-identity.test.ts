import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { databaseAvailable, SKIP_REASON, withRollback } from "./harness";

let available = false;
before(async () => {
  available = await databaseAvailable();
});

describe("tatva pm identity tables", () => {
  it("keeps PM identity and token rows off the public API roles", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    const grants = await withRollback(async (db) => {
      const rows = await db.query<{ table_name: string; grantee: string; privilege_type: string }>(
        `select table_name, grantee, privilege_type
           from information_schema.role_table_grants
          where table_schema = 'public'
            and table_name in ('tatva_pm_identities', 'tatva_ops_token_store')
            and grantee in ('anon', 'authenticated', 'PUBLIC')`,
      );
      return rows;
    });
    assert.deepEqual(grants, []);
  });
});
