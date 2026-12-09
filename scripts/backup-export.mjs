#!/usr/bin/env node
// Application-level backup of the Supabase project used by IDENTITI.
//
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/backup-export.mjs <out-dir>
//
// Thin wrapper around scripts/lib/backup-kit.mjs. Prefer scripts/backup-data.mjs
// for local ops (writes under backups/). Nightly CI: .github/workflows/db-backup.yml.
import { createServiceClient, runExport } from "./lib/backup-kit.mjs";

const url = process.env.SUPABASE_URL?.trim();
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const out = process.argv[2];
if (!url || !key || !out) {
  console.error(
    "usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/backup-export.mjs <out-dir>",
  );
  process.exit(2);
}

const client = createServiceClient(url, key);
const manifest = await runExport(client, out, { includeStorage: false });
const total = Object.values(manifest.tables).reduce((sum, count) => sum + count, 0);
console.log(
  `exported ${Object.keys(manifest.tables).length} tables, ${total} rows, ${manifest.auth_users} users in ${manifest.seconds}s`,
);
if (manifest.errors.length) {
  console.error(`errors:\n${manifest.errors.join("\n")}`);
  process.exit(1);
}
