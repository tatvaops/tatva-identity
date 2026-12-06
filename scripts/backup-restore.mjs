#!/usr/bin/env node
// Restore a backup made by scripts/backup-export.mjs into a Supabase project
// that already has the schema (supabase/bundles/identiti-schema-production.sql).
//
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/backup-restore.mjs <backup-dir> [--users]
//
// --users first re-creates the auth users with their original ids (they sign
// in again with WhatsApp OTP; no passwords are restored). Tables are upserted
// in passes: a table whose rows reference a table not yet restored fails on a
// foreign key and is retried in the next pass, until everything is in or no
// progress is possible. Safe to re-run (upsert on primary key).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL?.trim();
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const dir = process.argv[2];
const withUsers = process.argv.includes("--users");
if (!url || !key || !dir) {
  console.error("usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/backup-restore.mjs <backup-dir> [--users]");
  process.exit(2);
}
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const CHUNK = 500;

if (withUsers) {
  const users = JSON.parse(readFileSync(join(dir, "auth-users.json"), "utf8"));
  let created = 0;
  for (const user of users) {
    const { error } = await supabase.auth.admin.createUser({
      id: user.id,
      email: user.email ?? undefined,
      phone: user.phone ?? undefined,
      email_confirm: Boolean(user.email_confirmed_at),
      phone_confirm: Boolean(user.phone_confirmed_at),
      user_metadata: user.user_metadata,
      app_metadata: user.app_metadata,
    });
    if (!error) created += 1;
    else if (!/already|registered|exists/i.test(error.message)) console.error(`user ${user.id}: ${error.message}`);
  }
  console.log(`users: ${created} created, ${users.length - created} already present or skipped`);
}

let pending = readdirSync(join(dir, "tables"))
  .filter((file) => file.endsWith(".json"))
  .map((file) => ({ name: file.replace(/\.json$/, ""), rows: JSON.parse(readFileSync(join(dir, "tables", file), "utf8")) }))
  .filter((table) => table.rows.length > 0);

for (let pass = 1; pending.length > 0; pass += 1) {
  const failed = [];
  for (const table of pending) {
    let error = null;
    for (let i = 0; i < table.rows.length && !error; i += CHUNK) {
      ({ error } = await supabase.from(table.name).upsert(table.rows.slice(i, i + CHUNK)));
    }
    if (error) failed.push({ ...table, error: error.message });
    else console.log(`pass ${pass}: ${table.name} (${table.rows.length} rows)`);
  }
  if (failed.length === pending.length) {
    console.error("no progress; remaining tables:");
    for (const table of failed) console.error(`  ${table.name}: ${table.error}`);
    process.exit(1);
  }
  pending = failed;
}
console.log("restore complete");
