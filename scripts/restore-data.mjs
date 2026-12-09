#!/usr/bin/env node
/**
 * ONE-SHOT restore from a local backup under backups/ (or an explicit path).
 *
 *   node --env-file=.env.local scripts/restore-data.mjs --confirm
 *   node --env-file=.env.local scripts/restore-data.mjs backup-20261209T120000Z --confirm --users
 *   node --env-file=.env.local scripts/restore-data.mjs latest --confirm --users
 *   node --env-file=.env.local scripts/restore-data.mjs --dry-run
 *   node --env-file=.env.local scripts/restore-data.mjs --confirm --merge   # upsert only, no truncate
 *
 * DESTRUCTIVE by default (truncate + reload). Requires --confirm.
 * Target project must already have schema (bundle + migrations in filename order).
 * Storage object binaries are not restored — see storage-manifest.json in the backup.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BACKUPS_DIR,
  createServiceClient,
  exitClean,
  listLocalBackups,
  listMigrationFiles,
  resolveBackupDir,
  resolveSupabaseEnv,
  runRestore,
} from "./lib/backup-kit.mjs";

function printUsage() {
  console.error(
    [
      "usage: node --env-file=.env.local scripts/restore-data.mjs [<backup>|latest] --confirm [--users] [--merge]",
      "       node --env-file=.env.local scripts/restore-data.mjs --dry-run [latest]",
      "",
      "  --confirm   required for real restore (truncate+reload unless --merge)",
      "  --users     recreate auth users with original ids (WhatsApp OTP login again)",
      "  --merge     upsert only (no truncate); safer for additive recovery",
      "  --dry-run   print plan only",
      "",
      `Local backups live in ${BACKUPS_DIR} (gitignored).`,
    ].join("\n"),
  );
}

async function main() {
  const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const flags = new Set(process.argv.slice(2).filter((a) => a.startsWith("--")));
  const dryRun = flags.has("--dry-run");
  const confirm = flags.has("--confirm");
  const withUsers = flags.has("--users");
  const merge = flags.has("--merge");
  const backupArg = args[0] || "latest";

  if (flags.has("--help") || flags.has("-h")) {
    printUsage();
    return 0;
  }

  const { url, key } = resolveSupabaseEnv();
  if (!url || !key) {
    console.error("Requires SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.");
    printUsage();
    return 2;
  }

  let dir;
  try {
    dir = resolveBackupDir(backupArg);
  } catch (error) {
    const available = listLocalBackups();
    if (dryRun) {
      console.log(`dry-run: ${String(error.message ?? error)}`);
      if (available.length) {
        console.log("available:");
        for (const b of available.slice(0, 10)) console.log(`  ${b.name}`);
      } else {
        console.log(`run: node --env-file=.env.local scripts/backup-data.mjs`);
      }
      console.log(
        `mode would be: ${merge ? "merge (upsert only)" : "one-shot truncate + reload"}${withUsers ? " + auth users" : ""}`,
      );
      return 0;
    }
    console.error(String(error.message ?? error));
    if (available.length) {
      console.error("available:");
      for (const b of available.slice(0, 10)) console.error(`  ${b.name}`);
    }
    return 2;
  }

  const manifestPath = join(dir, "manifest.json");
  const manifest = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, "utf8"))
    : null;
  const localMigrations = listMigrationFiles();

  console.log(`backup: ${dir}`);
  console.log(`target: ${new URL(url).host}`);
  if (manifest) {
    console.log(
      `taken_at: ${manifest.taken_at} | tables: ${Object.keys(manifest.tables ?? {}).length} | users: ${manifest.auth_users ?? "?"}`,
    );
    if (manifest.migrations_at_backup?.length) {
      console.log(`migrations in backup: ${manifest.migrations_at_backup.length}`);
    }
  }
  console.log(
    `migrations in repo now: ${localMigrations.length} (apply bundle + newer files before restore on empty DB)`,
  );
  console.log(
    `mode: ${merge ? "merge (upsert only)" : "one-shot truncate + reload"}${withUsers ? " + auth users" : ""}`,
  );

  if (dryRun) {
    console.log("dry-run: no changes made.");
    return 0;
  }

  if (!confirm) {
    console.error("refusing: pass --confirm to run a restore (destructive unless --merge).");
    return 2;
  }

  if (!merge) {
    console.warn(
      "WARNING: this will DELETE existing rows in public tables present in the backup, then reload from the dump.",
    );
  }

  const { supabase } = createServiceClient(url, key);
  const result = await runRestore(supabase, dir, { withUsers, truncate: !merge });
  console.log(`restore complete: ${result.tables} tables, ${result.rows} rows loaded`);
  console.log(
    "Note: storage files are not restored automatically. Re-copy identity-public / identity-private if needed (see storage-manifest.json).",
  );
  return 0;
}

const code = await main().catch((error) => {
  console.error(String(error.message ?? error));
  return 1;
});
await exitClean(code);
