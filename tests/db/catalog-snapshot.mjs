#!/usr/bin/env node
// Read-only snapshot of a database's schema metadata: tables, columns, policies,
// grants, functions and who may execute them, views, indexes, constraints,
// triggers, storage bucket limits and default privileges.
//
// Use it to answer "does this database match what the migrations in this
// repository would build?" before applying new migrations:
//
//   node tests/db/catalog-snapshot.mjs --out=local.json
//   CATALOG_DATABASE_URL="postgres://…" node tests/db/catalog-snapshot.mjs --out=staging.json
//   node tests/db/catalog-diff.mjs local.json staging.json
//
// Safety: the session is forced read-only and everything runs inside
// BEGIN TRANSACTION READ ONLY … ROLLBACK. Only catalog and information_schema
// metadata is read, plus a handful of aggregate facts (operator count, the
// demo-data flag, how many accounts can sign in with a password). No row of
// user data is selected. The connection string is never printed or stored.
//
// Without CATALOG_DATABASE_URL it snapshots the local test database.
import { writeFileSync } from "node:fs";
import pg from "pg";

const args = process.argv.slice(2);
const out = args.find((arg) => arg.startsWith("--out="))?.slice(6);
if (!out) {
  console.error("usage: node tests/db/catalog-snapshot.mjs --out=<file.json>");
  process.exit(2);
}

const remote = process.env.CATALOG_DATABASE_URL?.trim();
const client = remote
  ? new pg.Client({
      connectionString: remote,
      // Supabase's pooler presents a certificate chain Node does not trust by default.
      ssl: /sslmode=disable/.test(remote) ? false : { rejectUnauthorized: false },
      statement_timeout: 20_000,
      connectionTimeoutMillis: 15_000,
      application_name: "identiti-readonly-catalog-snapshot",
    })
  : new pg.Client({
      connectionString: process.env.STACK_DATABASE_URL ?? "postgres://postgres@127.0.0.1:54329/identiti",
      statement_timeout: 20_000,
    });

const REQUIRED = {
  server: `select current_setting('server_version') as version,
                  current_setting('transaction_read_only') as tx_read_only`,
  default_acl: `select pg_get_userbyid(d.defaclrole) as for_role, coalesce(n.nspname, '(all schemas)') as schema,
                       d.defaclobjtype as objtype, d.defaclacl::text as acl
                from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace
                order by 1, 2, 3`,
  tables: `select c.relname as name, c.relrowsecurity as rls, c.relforcerowsecurity as force_rls
           from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'p') order by 1`,
  columns: `select table_name, column_name, data_type, is_nullable, column_default
            from information_schema.columns where table_schema = 'public' order by 1, ordinal_position`,
  views: `select c.relname as name, coalesce(array_to_string(c.reloptions, ','), '') as options,
                 pg_get_viewdef(c.oid, true) as definition
          from pg_class c join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'public' and c.relkind = 'v' order by 1`,
  policies: `select schemaname, tablename, policyname, permissive, array_to_string(roles, ',') as roles, cmd,
                    qual, with_check
             from pg_policies where schemaname in ('public', 'storage') order by 1, 2, 3`,
  table_grants: `select table_name, grantee, string_agg(privilege_type, ',' order by privilege_type) as privileges
                 from information_schema.role_table_grants
                 where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC')
                 group by 1, 2 order by 1, 2`,
  column_grants: `select table_name, grantee, privilege_type, string_agg(column_name, ',' order by column_name) as columns
                  from information_schema.column_privileges
                  where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC')
                  group by 1, 2, 3 order by 1, 2, 3`,
  functions: `select p.proname as name, pg_get_function_identity_arguments(p.oid) as args,
                     p.prosecdef as security_definer, coalesce(array_to_string(p.proconfig, ','), '') as config,
                     has_function_privilege('anon', p.oid, 'execute') as anon_execute,
                     has_function_privilege('authenticated', p.oid, 'execute') as authenticated_execute,
                     md5(regexp_replace(p.prosrc, '\\s+', ' ', 'g')) as body_md5
              from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' order by 1, 2`,
  indexes: `select tablename, indexname, indexdef from pg_indexes where schemaname = 'public' order by 1, 2`,
  constraints: `select rel.relname as table_name, con.conname as name, con.contype as type,
                       pg_get_constraintdef(con.oid, true) as definition
                from pg_constraint con join pg_class rel on rel.oid = con.conrelid
                join pg_namespace n on n.oid = rel.relnamespace
                where n.nspname = 'public' order by 1, 2`,
  triggers: `select event_object_schema as schema, event_object_table as table_name, trigger_name,
                    string_agg(event_manipulation, ',' order by event_manipulation) as events, action_timing,
                    action_statement
             from information_schema.triggers
             where event_object_schema in ('public', 'auth', 'storage')
             group by 1, 2, 3, 5, 6 order by 1, 2, 3`,
  buckets: `select id, public, file_size_limit, allowed_mime_types from storage.buckets order by 1`,
};

// Facts that may not exist on one side; a failure is recorded, not fatal.
const OPTIONAL = {
  migration_history: `select version, name from supabase_migrations.schema_migrations order by version`,
  operator_count: `select count(*)::int as platform_admin_rows from public.platform_admins`,
  demo_flag: `select seed_data_enabled from public.platform_settings where id = 1`,
  seed_manifest_count: `select count(*)::int as seed_manifest_rows from public.seed_manifest`,
  accounts_with_password: `select count(*)::int as accounts_total,
                                  count(*) filter (where coalesce(encrypted_password, '') <> '')::int as with_password,
                                  count(*) filter (where raw_user_meta_data ->> 'auth_provider' = 'seed')::int as seeded
                           from auth.users`,
};

const snapshot = { source: remote ? "remote" : "local", taken_at: new Date().toISOString() };

await client.connect();
try {
  await client.query("set default_transaction_read_only = on");
  await client.query("begin transaction read only");
  for (const [key, sql] of Object.entries(REQUIRED)) {
    snapshot[key] = (await client.query(sql)).rows;
  }
  for (const [key, sql] of Object.entries(OPTIONAL)) {
    await client.query("savepoint optional_fact");
    try {
      snapshot[key] = (await client.query(sql)).rows;
    } catch (error) {
      await client.query("rollback to savepoint optional_fact");
      snapshot[key] = { unavailable: String(error.message) };
    }
  }
} finally {
  await client.query("rollback").catch(() => undefined);
  await client.end();
}

writeFileSync(out, `${JSON.stringify(snapshot, null, 2)}\n`);
const count = (value) => (Array.isArray(value) ? value.length : "n/a");
console.log(
  `${snapshot.source}: PostgreSQL ${snapshot.server[0].version}, read-only=${snapshot.server[0].tx_read_only}, ` +
    `${count(snapshot.tables)} tables, ${count(snapshot.policies)} policies, ${count(snapshot.functions)} functions, ` +
    `${count(snapshot.indexes)} indexes -> ${out}`,
);
