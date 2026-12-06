import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { anon, databaseAvailable, SKIP_REASON, user, withRollback, type Persona } from "./harness";

/**
 * A policy that references a column the caller may not read, or a policy that
 * queries its own table, does not fail when it is created. It fails on every
 * query, for every user, and the application turns that error into an empty
 * list. This test reads one row from every table and view each API role has
 * been granted, so that class of defect cannot ship again.
 */

let available = false;
before(async () => {
  available = await databaseAvailable();
});

type Relation = { relname: string };

async function readableRelations(role: "anon" | "authenticated"): Promise<string[]> {
  return withRollback(async (db) => {
    const rows = await db.query<Relation>(
      `select c.relname
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'v', 'p')
         and has_any_column_privilege($1, c.oid, 'select')
       order by 1`,
      [role],
    );
    return rows.map((row) => row.relname);
  });
}

/** Column list the role may select, so the probe never trips on an ungranted column of its own table. */
async function selectableColumns(role: "anon" | "authenticated", relation: string): Promise<string[]> {
  return withRollback(async (db) => {
    const rows = await db.query<{ attname: string }>(
      `select a.attname
       from pg_attribute a
       where a.attrelid = ('public.' || quote_ident($2))::regclass and a.attnum > 0 and not a.attisdropped
         and has_column_privilege($1, a.attrelid, a.attnum, 'select')
       order by a.attnum`,
      [role, relation],
    );
    return rows.map((row) => row.attname);
  });
}

async function probe(persona: Persona, role: "anon" | "authenticated") {
  const failures: string[] = [];
  for (const relation of await readableRelations(role)) {
    const columns = await selectableColumns(role, relation);
    if (columns.length === 0) continue;
    await withRollback(async (db) => {
      await db.as(persona);
      const list = columns.map((column) => `"${column}"`).join(", ");
      const result = await db.attempt(`select ${list} from public."${relation}" limit 1`);
      if (result.error) failures.push(`${relation}: ${result.error.message}`);
    });
  }
  return failures;
}

describe("every granted table and view can actually be read", () => {
  it("as an anonymous visitor", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    assert.deepEqual(await probe(anon, "anon"), []);
  });

  it("as a signed-in member", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    const member = await withRollback(async (db) => {
      const row = await db.one<{ id: string }>(`select id from public.profiles order by created_at limit 1`);
      return row.id;
    });
    assert.deepEqual(await probe(user(member), "authenticated"), []);
  });
});
