#!/usr/bin/env node
// Application-level backup of the Supabase project used by IDENTITI.
//
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/backup-export.mjs <out-dir>
//
// Exports every table in the public schema (discovered from the PostgREST
// schema, so new tables are included automatically) as JSON, plus the auth
// user list (ids, phone, email, metadata; never password hashes) through the
// admin API. Uses only the service-role key the app already has: no database
// password or extra database role is needed. Writes <out-dir>/tables/*.json,
// <out-dir>/auth-users.json and <out-dir>/manifest.json.
//
// Run nightly by .github/workflows/db-backup.yml, which encrypts the result.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL?.trim();
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const out = process.argv[2];
if (!url || !key || !out) {
  console.error("usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/backup-export.mjs <out-dir>");
  process.exit(2);
}

const PAGE = 1000;
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
mkdirSync(join(out, "tables"), { recursive: true });

async function listTables() {
  const response = await fetch(`${url}/rest/v1/`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!response.ok) throw new Error(`schema discovery failed: HTTP ${response.status}`);
  const spec = await response.json();
  const definitions = spec.definitions ?? {};
  return Object.keys(spec.paths ?? {})
    .filter((path) => path !== "/" && !path.startsWith("/rpc/"))
    .map((path) => path.slice(1))
    .filter((name) => definitions[name])
    // Views (no primary key markers) are derived data; skip them.
    .filter((name) => JSON.stringify(definitions[name]).includes("<pk/>"))
    .map((name) => {
      const properties = definitions[name].properties ?? {};
      const keys = Object.entries(properties)
        .filter(([, value]) => String(value.description ?? "").includes("<pk/>"))
        .map(([column]) => column);
      return { name, order: keys.length ? keys : Object.keys(properties).slice(0, 1) };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function exportTable(table) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    let query = supabase.from(table.name).select("*").range(from, from + PAGE - 1);
    for (const column of table.order) query = query.order(column, { ascending: true });
    const { data, error } = await query;
    if (error) throw new Error(`${table.name}: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  writeFileSync(join(out, "tables", `${table.name}.json`), JSON.stringify(rows));
  return rows.length;
}

async function exportUsers() {
  const users = [];
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`auth users: ${error.message}`);
    for (const user of data.users) {
      users.push({
        id: user.id,
        email: user.email ?? null,
        phone: user.phone ?? null,
        user_metadata: user.user_metadata ?? {},
        app_metadata: user.app_metadata ?? {},
        created_at: user.created_at,
        email_confirmed_at: user.email_confirmed_at ?? null,
        phone_confirmed_at: user.phone_confirmed_at ?? null,
      });
    }
    if (data.users.length < 1000) break;
  }
  writeFileSync(join(out, "auth-users.json"), JSON.stringify(users));
  return users.length;
}

const started = Date.now();
const manifest = { taken_at: new Date().toISOString(), source: new URL(url).host, tables: {}, auth_users: 0, errors: [] };
for (const table of await listTables()) {
  try {
    manifest.tables[table.name] = await exportTable(table);
  } catch (error) {
    manifest.errors.push(String(error.message ?? error));
  }
}
try {
  manifest.auth_users = await exportUsers();
} catch (error) {
  manifest.errors.push(String(error.message ?? error));
}
manifest.seconds = Math.round((Date.now() - started) / 1000);
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2));
const total = Object.values(manifest.tables).reduce((sum, count) => sum + count, 0);
console.log(`exported ${Object.keys(manifest.tables).length} tables, ${total} rows, ${manifest.auth_users} users in ${manifest.seconds}s`);
if (manifest.errors.length) {
  console.error(`errors:\n${manifest.errors.join("\n")}`);
  process.exit(1);
}
