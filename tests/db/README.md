# Database tests

These tests run the repository's real migrations on a throwaway local PostgreSQL
database and then act as different callers (anonymous visitor, signed-in person,
organisation staff, platform operator) to prove what Row Level Security, grants,
triggers and RPC privileges actually allow. Nothing here touches a Supabase
project.

## What is real and what is not

| Real | Emulated by `shim.sql` |
| --- | --- |
| Every statement in `supabase/migrations/*.sql`, applied in filename order, one transaction per file | The roles `anon`, `authenticated`, `service_role`, `authenticator` |
| Row Level Security, column grants, constraints, triggers, security-definer functions | The `auth` schema (`auth.users`, `auth.identities`, `auth.uid()`, `auth.role()`, `auth.jwt()`, `auth.email()`) |
| PostgreSQL 17 semantics, including real concurrent transactions | The `storage` schema tables and helpers (`storage.buckets`, `storage.objects`, `storage.foldername()`) |
| | `pgcrypto` in an `extensions` schema, and Supabase's default privileges |

Tests switch role and JWT claims the same way PostgREST does for a Supabase
request (`set local role …` plus `request.jwt.claims`), so a policy that lets a
test through would let the same API request through.

**Not covered:** Supabase Auth (GoTrue), the Storage HTTP API, PostgREST query
parsing, and anything in the Next.js layer. Those need a real Supabase project
(a disposable staging project, or `supabase start` with Docker).

## Run

Needs the PostgreSQL 15+ server and client binaries (`initdb`, `postgres`,
`psql`, `pg_isready`) on `PATH`, or `PG_BIN` pointing at their directory.

```bash
npm run db:serve      # terminal 1: private cluster on 127.0.0.1:54329 (Ctrl+C stops it)
npm run db:reset      # terminal 2: rebuild the database from the migrations (~15 s)
npm run test:db
```

The cluster lives in `tests/.cache/pgdata` (git-ignored), listens on loopback
only, and uses trust authentication because it holds nothing but fixtures. It is
separate from any PostgreSQL service already installed on the machine.

When the database is not running, every test in this folder skips itself with a
message instead of failing, so `npm test` and CI jobs without PostgreSQL stay
green. `npm run test:db` is the explicit gate.

## Default-grant regimes

Classic Supabase projects grant every new table, sequence and function in
`public` to `anon` and `authenticated` by default, so RLS is the gate and
`revoke … from public` alone does not lock a function down. Newer projects can
be created without those default grants. The migrations must be safe under both:

```bash
npm run db:reset -- --grants=classic                       # default
npm run db:reset -- --grants=none --db=identiti_nogrants
STACK_DATABASE_URL=postgres://postgres@127.0.0.1:54329/identiti_nogrants npm run test:db
```

## Writing a test

```ts
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { databaseAvailable, SKIP_REASON, user, withRollback } from "./harness";

let available = false;
before(async () => { available = await databaseAvailable(); });

describe("private documents", () => {
  it("are invisible to an unrelated signed-in person", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const stranger = await db.createUser();
      await db.asOwner();
      await db.query(`insert into public.profile_documents (profile_id, label, storage_path) values ($1, 'Licence', $2)`,
        [owner, `${owner}/documents/licence.pdf`]);
      await db.as(user(stranger));
      assert.equal((await db.query(`select 1 from public.profile_documents`)).length, 0);
    });
  });
});
```

- `withRollback` gives each test its own connection inside a transaction that is
  always rolled back, so tests cannot leak state into each other.
- `db.as(persona)` acts as `anon`, `user(id)` or `serviceRole`; `db.asOwner()`
  returns to the migration owner for fixtures and for inspecting results.
- `db.attempt(sql)` runs a statement that may be refused and returns the error
  without aborting the transaction. `db.isBlocked(sql)` is true when it was
  refused or silently affected no rows (RLS filters `UPDATE`/`DELETE` to zero rows
  rather than raising).
- `withConnections(n, fn)` opens independent connections for real race tests.
  Those commit, so clean up what you create.

Every confirmed database defect gets a test here that fails before the fixing
migration and passes after it.
