#!/usr/bin/env node
/**
 * Full application-level backup → backups/backup-<stamp>/
 *
 *   node --env-file=.env.local scripts/backup-data.mjs
 *   node --env-file=.env.local scripts/backup-data.mjs --dry-run
 *   node --env-file=.env.local scripts/backup-data.mjs --no-storage
 *
 * Prerequisites: SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) + SUPABASE_SERVICE_ROLE_KEY.
 * Uses the service-role API (Windows-friendly). No pg_dump required.
 * Dumps are gitignored under backups/.
 */
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import {
  BACKUPS_DIR,
  createServiceClient,
  exitClean,
  listMigrationFiles,
  listTables,
  printPgDumpHint,
  resolveSupabaseEnv,
  runExport,
  stampUtc,
} from "./lib/backup-kit.mjs";

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const includeStorage = !process.argv.includes("--no-storage");

  const { url, key } = resolveSupabaseEnv();
  if (!url || !key) {
    console.error(
      "usage: node --env-file=.env.local scripts/backup-data.mjs [--dry-run] [--no-storage]\n" +
        "Requires SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.",
    );
    return 2;
  }

  if (dryRun) {
    const tables = await listTables(url, key);
    const migrations = listMigrationFiles();
    console.log(`dry-run: would backup ${tables.length} tables from ${new URL(url).host}`);
    console.log(`migrations tracked: ${migrations.length}`);
    console.log(
      `storage buckets: ${includeStorage ? "identity-public, identity-private (manifest only)" : "skipped"}`,
    );
    console.log(`output root: ${BACKUPS_DIR}`);
    printPgDumpHint();
    return 0;
  }

  const client = createServiceClient(url, key);
  mkdirSync(BACKUPS_DIR, { recursive: true });
  const stamp = stampUtc();
  const outDir = join(BACKUPS_DIR, `backup-${stamp}`);
  mkdirSync(outDir, { recursive: true });

  console.log(`backing up ${new URL(url).host} → ${outDir}`);
  try {
    const manifest = await runExport(client, outDir, { includeStorage });
    const total = Object.values(manifest.tables).reduce((sum, count) => sum + count, 0);
    console.log(
      `ok: ${Object.keys(manifest.tables).length} tables, ${total} rows, ${manifest.auth_users} users` +
        (manifest.storage
          ? `, storage objects ${Object.values(manifest.storage.buckets).reduce((s, b) => s + (b.objects || 0), 0)}`
          : "") +
        ` in ${manifest.seconds}s`,
    );
    console.log(`manifest: ${join(outDir, "manifest.json")}`);
    if (manifest.errors.length) {
      console.error(`errors:\n${manifest.errors.join("\n")}`);
      return 1;
    }
    printPgDumpHint();
    return 0;
  } catch (error) {
    console.error(String(error.message ?? error));
    try {
      rmSync(outDir, { recursive: true, force: true });
    } catch {
      // leave partial for inspection
    }
    return 1;
  }
}

const code = await main().catch((error) => {
  console.error(String(error.message ?? error));
  return 1;
});
await exitClean(code);
