/**
 * Database test harness.
 *
 * Runs assertions against a throwaway PostgreSQL database built from
 * supabase/migrations (see tests/db/README.md). Each test runs inside a
 * transaction that is always rolled back, and switches Postgres role and JWT
 * claims exactly the way PostgREST does for a Supabase request, so Row Level
 * Security, grants, triggers and RPC privileges are exercised for real.
 *
 *   node tests/db/local-db.mjs serve      (once, in another terminal)
 *   node tests/db/local-db.mjs reset
 *   npm run test:db
 */
import { randomUUID } from "node:crypto";
import { Client, type QueryResultRow } from "pg";

export const DATABASE_URL = process.env.STACK_DATABASE_URL ?? "postgres://postgres@127.0.0.1:54329/identiti";

export type Persona =
  | { role: "anon" }
  | { role: "authenticated"; userId: string }
  | { role: "service_role" };

export const anon: Persona = { role: "anon" };
export const serviceRole: Persona = { role: "service_role" };
export function user(userId: string): Persona {
  return { role: "authenticated", userId };
}

export type DbError = Error & { code?: string; constraint?: string; table?: string };

/** SQLSTATE values that mean "the database refused this on purpose". */
export const DENIED_CODES = new Set([
  "42501", // insufficient_privilege (missing grant, or RLS WITH CHECK violation)
  "P0001", // raise exception from a function or trigger
  "23514", // check constraint
  "23505", // unique violation
  "23503", // foreign key violation
  "23502", // not-null violation
]);

let reachable: boolean | null = null;

/** True when the local test database accepts connections. Tests skip themselves otherwise. */
export async function databaseAvailable(): Promise<boolean> {
  if (reachable !== null) return reachable;
  const client = new Client({ connectionString: DATABASE_URL, connectionTimeoutMillis: 2000 });
  try {
    await client.connect();
    await client.query("select 1 from stack.applied_migrations limit 1");
    reachable = true;
  } catch {
    reachable = false;
  } finally {
    await client.end().catch(() => undefined);
  }
  return reachable;
}

export const SKIP_REASON =
  "local test database is not running (start it with `node tests/db/local-db.mjs serve`, then `node tests/db/local-db.mjs reset`)";

export class Db {
  private savepoint = 0;

  constructor(private readonly client: Client) {}

  /** Act as a Supabase caller: same role switch and claims PostgREST applies per request. */
  async as(persona: Persona): Promise<this> {
    await this.client.query("reset role");
    const claims =
      persona.role === "authenticated"
        ? { sub: persona.userId, role: "authenticated", aud: "authenticated" }
        : { role: persona.role };
    await this.client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    await this.client.query(`set local role ${persona.role}`);
    return this;
  }

  /** Back to the migration owner (bypasses RLS). Use for fixtures and for inspecting results. */
  async asOwner(): Promise<this> {
    await this.client.query("reset role");
    await this.client.query("select set_config('request.jwt.claims', '', true)");
    return this;
  }

  async query<Row extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] = []): Promise<Row[]> {
    const result = await this.client.query<Row>(sql, params);
    return result.rows;
  }

  async one<Row extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] = []): Promise<Row> {
    const rows = await this.query<Row>(sql, params);
    if (rows.length !== 1) throw new Error(`expected exactly one row, got ${rows.length}: ${sql}`);
    return rows[0];
  }

  /**
   * Run a statement that may be refused. Returns the error (or null when it
   * succeeded) and how many rows were affected, without aborting the surrounding
   * transaction. An UPDATE or DELETE filtered out by RLS "succeeds" with
   * rowCount 0, so callers should check rowCount as well as the error.
   */
  async attempt(sql: string, params: unknown[] = []): Promise<{ error: DbError | null; rowCount: number; rows: QueryResultRow[] }> {
    const name = `attempt_${(this.savepoint += 1)}`;
    await this.client.query(`savepoint ${name}`);
    try {
      const result = await this.client.query(sql, params);
      await this.client.query(`release savepoint ${name}`);
      return { error: null, rowCount: result.rowCount ?? 0, rows: result.rows };
    } catch (error) {
      await this.client.query(`rollback to savepoint ${name}`);
      return { error: error as DbError, rowCount: 0, rows: [] };
    }
  }

  /** True when the statement was refused outright or silently affected no rows. */
  async isBlocked(sql: string, params: unknown[] = []): Promise<boolean> {
    const result = await this.attempt(sql, params);
    if (result.error) {
      if (!result.error.code || !DENIED_CODES.has(result.error.code)) {
        throw new Error(`statement failed for an unexpected reason (${result.error.code}): ${result.error.message}`);
      }
      return true;
    }
    return result.rowCount === 0;
  }

  /**
   * Create a signed-up person the way Supabase Auth does: a row in auth.users,
   * which fires the repository's handle_new_user trigger and creates the profile.
   */
  async createUser(options: { fullName?: string; handle?: string; phoneDigits?: string } = {}): Promise<string> {
    await this.asOwner();
    const id = randomUUID();
    const digits = options.phoneDigits ?? `9${Math.floor(100000000 + Math.random() * 899999999)}`;
    await this.client.query(
      `insert into auth.users (instance_id, id, aud, role, email, phone, email_confirmed_at, phone_confirmed_at,
                               raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
       values ('00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated', $2, $3, now(), now(),
               '{"provider":"email","providers":["email"]}'::jsonb, $4::jsonb, now(), now())`,
      [
        id,
        `phone_91${digits}@tatvaops.local`,
        `+91${digits}`,
        JSON.stringify({ auth_provider: "whatsapp-otp", identity_key: `phone:+91${digits}` }),
      ],
    );
    if (options.fullName || options.handle) {
      await this.client.query(
        `update public.profiles set full_name = coalesce($2, full_name), handle = coalesce($3, handle) where id = $1`,
        [id, options.fullName ?? null, options.handle ?? null],
      );
    }
    return id;
  }
}

/** Run `fn` against a fresh connection inside a transaction that is always rolled back. */
export async function withRollback<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    await client.query("begin");
    return await fn(new Db(client));
  } finally {
    await client.query("rollback").catch(() => undefined);
    await client.end();
  }
}

/**
 * Open several independent connections for concurrency tests. Unlike
 * withRollback these COMMIT, so the callback must clean up what it creates.
 */
export async function withConnections<T>(count: number, fn: (clients: Client[]) => Promise<T>): Promise<T> {
  const clients = await Promise.all(
    Array.from({ length: count }, async () => {
      const client = new Client({ connectionString: DATABASE_URL });
      await client.connect();
      return client;
    }),
  );
  try {
    return await fn(clients);
  } finally {
    await Promise.all(clients.map((client) => client.end().catch(() => undefined)));
  }
}

/** Can `role` execute `public.<fn>` (any overload)? Reads the catalog, so it needs no call arguments. */
export async function canExecute(db: Db, role: "anon" | "authenticated", fn: string): Promise<boolean> {
  await db.asOwner();
  const rows = await db.query<{ allowed: boolean }>(
    `select bool_or(has_function_privilege($1, p.oid, 'execute')) as allowed
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = $2`,
    [role, fn],
  );
  if (rows[0]?.allowed === null || rows.length === 0) throw new Error(`function public.${fn} does not exist`);
  return rows[0].allowed;
}
