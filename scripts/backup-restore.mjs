#!/usr/bin/env node
// Restore a backup made by scripts/backup-export.mjs / backup-data.mjs into a
// Supabase project that already has the schema.
//
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/backup-restore.mjs <backup-dir> [--users]
//
// Upsert-only (merge). For destructive one-shot truncate+reload use:
//   node --env-file=.env.local scripts/restore-data.mjs <backup> --confirm --users
import { createServiceClient, runRestore } from "./lib/backup-kit.mjs";

const url = process.env.SUPABASE_URL?.trim();
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const dir = process.argv[2];
const withUsers = process.argv.includes("--users");
if (!url || !key || !dir) {
  console.error(
    "usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/backup-restore.mjs <backup-dir> [--users]",
  );
  process.exit(2);
}

const { supabase } = createServiceClient(url, key);
await runRestore(supabase, dir, { withUsers, truncate: false });
console.log("restore complete");
