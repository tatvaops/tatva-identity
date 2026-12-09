/**
 * Shared backup/restore helpers for IDENTITI (Supabase service-role API).
 * No database password required. Does not touch RLS policies.
 */
import { createClient } from "@supabase/supabase-js";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import https from "node:https";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const PAGE = 1000;
export const CHUNK = 500;
export const STORAGE_BUCKETS = ["identity-public", "identity-private"];

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
export const BACKUPS_DIR = join(ROOT, "backups");
export const MIGRATIONS_DIR = join(ROOT, "supabase", "migrations");

export function resolveSupabaseEnv() {
  const url = (
    process.env.SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    ""
  );
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  return { url, key };
}

/** Close keep-alive sockets. Prefer natural exit on win32 (process.exit races libuv). */
export async function exitClean(code = 0) {
  process.exitCode = code;
  try {
    const undici = await import("node:undici");
    const dispatcher = undici.getGlobalDispatcher?.();
    if (dispatcher?.close) await dispatcher.close();
    else if (dispatcher?.destroy) dispatcher.destroy();
  } catch {
    // undici unavailable — fall through
  }
  await new Promise((resolve) => setImmediate(resolve));
  // process.exit after fetch/undici aborts on some Windows Node builds
  // (UV_HANDLE_CLOSING). Natural exit with exitCode is reliable there.
  if (process.platform !== "win32") process.exit(code);
}

/** One-shot HTTPS JSON GET — no keep-alive agent (clean exit on Windows). */
export function httpsGetJson(urlString, headers = {}) {
  return new Promise((resolvePromise, reject) => {
    const url = new URL(urlString);
    const req = https.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || 443,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        agent: false,
        headers: { ...headers, Connection: "close" },
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          if ((res.statusCode ?? 500) >= 400) {
            reject(new Error(`HTTP ${res.statusCode}: ${text.slice(0, 200)}`));
            return;
          }
          try {
            resolvePromise(JSON.parse(text));
          } catch (error) {
            reject(error);
          }
        });
      },
    );
    req.on("error", reject);
    req.end();
  });
}

export function createServiceClient(url = resolveSupabaseEnv().url, key = resolveSupabaseEnv().key) {
  if (!url || !key) {
    throw new Error(
      "Set SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY. " +
        "Example: node --env-file=.env.local scripts/backup-data.mjs",
    );
  }
  return {
    url,
    key,
    supabase: createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init = {}) =>
          fetch(input, {
            ...init,
            headers: { ...(init.headers ?? {}), Connection: "close" },
          }),
      },
    }),
  };
}

export function stampUtc(date = new Date()) {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export function listMigrationFiles() {
  if (!existsSync(MIGRATIONS_DIR)) return [];
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".sql"))
    .sort();
}

export async function listTables(url, key) {
  let spec;
  try {
    spec = await httpsGetJson(`${url}/rest/v1/`, {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Accept: "application/openapi+json, application/json",
    });
  } catch (error) {
    throw new Error(`schema discovery failed: ${error.message ?? error}`);
  }
  const definitions = spec.definitions ?? {};
  return Object.keys(spec.paths ?? {})
    .filter((path) => path !== "/" && !path.startsWith("/rpc/"))
    .map((path) => path.slice(1))
    .filter((name) => definitions[name])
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

export async function exportTable(supabase, table, outFile) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    let query = supabase.from(table.name).select("*").range(from, from + PAGE - 1);
    for (const column of table.order) query = query.order(column, { ascending: true });
    const { data, error } = await query;
    if (error) throw new Error(`${table.name}: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  writeFileSync(outFile, JSON.stringify(rows));
  return rows.length;
}

export async function exportUsers(supabase, outFile) {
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
  writeFileSync(outFile, JSON.stringify(users));
  return users.length;
}

async function listBucketObjects(supabase, bucket) {
  const objects = [];
  const queue = [""];
  while (queue.length) {
    const prefix = queue.shift();
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await supabase.storage.from(bucket).list(prefix, {
        limit: PAGE,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      if (error) throw new Error(`${bucket}${prefix ? `/${prefix}` : ""}: ${error.message}`);
      if (!data?.length) break;
      for (const entry of data) {
        const path = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.id == null && entry.metadata == null) {
          // Folder marker — descend.
          queue.push(path);
        } else {
          objects.push({
            name: path,
            id: entry.id ?? null,
            updated_at: entry.updated_at ?? null,
            created_at: entry.created_at ?? null,
            last_accessed_at: entry.last_accessed_at ?? null,
            metadata: entry.metadata ?? null,
          });
        }
      }
      if (data.length < PAGE) break;
    }
  }
  return objects;
}

export async function exportStorageManifest(supabase, outDir) {
  const storageDir = join(outDir, "storage");
  mkdirSync(storageDir, { recursive: true });
  const summary = { buckets: {}, note: "Object list only — binary files are not downloaded." };
  for (const bucket of STORAGE_BUCKETS) {
    try {
      const objects = await listBucketObjects(supabase, bucket);
      writeFileSync(join(storageDir, `${bucket}.json`), JSON.stringify(objects, null, 2));
      summary.buckets[bucket] = { objects: objects.length, ok: true };
    } catch (error) {
      summary.buckets[bucket] = { objects: 0, ok: false, error: String(error.message ?? error) };
    }
  }
  writeFileSync(join(outDir, "storage-manifest.json"), JSON.stringify(summary, null, 2));
  return summary;
}

export async function runExport({ url, key, supabase }, outDir, { includeStorage = true } = {}) {
  mkdirSync(join(outDir, "tables"), { recursive: true });
  const started = Date.now();
  const migrations = listMigrationFiles();
  const manifest = {
    format: "identiti-backup-v1",
    taken_at: new Date().toISOString(),
    source: new URL(url).host,
    method: "supabase-service-role-api",
    migrations_at_backup: migrations,
    schema_hint:
      "Target must already have schema. Apply supabase/bundles/identiti-schema-production.sql then newer files in supabase/migrations/ in filename order.",
    tables: {},
    auth_users: 0,
    storage: null,
    errors: [],
  };

  for (const table of await listTables(url, key)) {
    try {
      manifest.tables[table.name] = await exportTable(
        supabase,
        table,
        join(outDir, "tables", `${table.name}.json`),
      );
    } catch (error) {
      manifest.errors.push(String(error.message ?? error));
    }
  }

  try {
    manifest.auth_users = await exportUsers(supabase, join(outDir, "auth-users.json"));
  } catch (error) {
    manifest.errors.push(String(error.message ?? error));
  }

  if (includeStorage) {
    try {
      manifest.storage = await exportStorageManifest(supabase, outDir);
      const failed = Object.values(manifest.storage.buckets).filter((b) => !b.ok);
      for (const bucket of failed) {
        manifest.errors.push(`storage: ${bucket.error}`);
      }
    } catch (error) {
      manifest.errors.push(String(error.message ?? error));
    }
  }

  writeFileSync(join(outDir, "migrations.txt"), `${migrations.join("\n")}${migrations.length ? "\n" : ""}`);
  manifest.seconds = Math.round((Date.now() - started) / 1000);
  writeFileSync(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
  return manifest;
}

function loadTableFiles(dir) {
  const tablesDir = join(dir, "tables");
  if (!existsSync(tablesDir)) throw new Error(`missing tables/ in ${dir}`);
  return readdirSync(tablesDir)
    .filter((file) => file.endsWith(".json"))
    .map((file) => {
      const name = file.replace(/\.json$/, "");
      const rows = JSON.parse(readFileSync(join(tablesDir, file), "utf8"));
      const order = rows[0] ? Object.keys(rows[0]).slice(0, 1) : ["id"];
      return { name, rows, order };
    });
}

export async function restoreUsers(supabase, dir) {
  const path = join(dir, "auth-users.json");
  if (!existsSync(path)) {
    console.warn("no auth-users.json; skipping users");
    return { created: 0, total: 0 };
  }
  const users = JSON.parse(readFileSync(path, "utf8"));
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
    else if (!/already|registered|exists/i.test(error.message)) {
      console.error(`user ${user.id}: ${error.message}`);
    }
  }
  return { created, total: users.length };
}

async function deleteAllRows(supabase, table) {
  const pk = table.order[0] ?? "id";
  let removed = 0;
  for (;;) {
    const { data, error: selectError } = await supabase
      .from(table.name)
      .select(pk)
      .limit(PAGE);
    if (selectError) return { ok: false, error: selectError.message, removed };
    if (!data?.length) return { ok: true, removed };
    const values = data.map((row) => row[pk]).filter((value) => value != null);
    if (!values.length) return { ok: true, removed };
    const { error } = await supabase.from(table.name).delete().in(pk, values);
    if (error) return { ok: false, error: error.message, removed };
    removed += values.length;
  }
}

export async function truncatePublicData(supabase, tables) {
  // Child-first: keep deleting until empty or stuck (FK cycles / protected rows).
  let pending = tables.map((t) => ({ name: t.name, order: t.order }));
  const emptied = [];
  for (let pass = 1; pending.length > 0 && pass <= 40; pass += 1) {
    const failed = [];
    for (const table of pending) {
      const result = await deleteAllRows(supabase, table);
      if (result.ok) {
        emptied.push({ name: table.name, removed: result.removed, pass });
        console.log(`truncate pass ${pass}: ${table.name} (−${result.removed})`);
      } else {
        failed.push({ ...table, error: result.error });
      }
    }
    if (failed.length === pending.length) {
      return { ok: false, emptied, remaining: failed };
    }
    pending = failed;
  }
  return { ok: pending.length === 0, emptied, remaining: pending };
}

export async function upsertTables(supabase, tables) {
  let pending = tables.filter((table) => table.rows.length > 0);
  for (let pass = 1; pending.length > 0; pass += 1) {
    const failed = [];
    for (const table of pending) {
      let error = null;
      for (let i = 0; i < table.rows.length && !error; i += CHUNK) {
        ({ error } = await supabase.from(table.name).upsert(table.rows.slice(i, i + CHUNK)));
      }
      if (error) failed.push({ ...table, error: error.message });
      else console.log(`upsert pass ${pass}: ${table.name} (${table.rows.length} rows)`);
    }
    if (failed.length === pending.length) {
      return { ok: false, remaining: failed };
    }
    pending = failed;
  }
  return { ok: true, remaining: [] };
}

export async function runRestore(supabase, dir, { withUsers = false, truncate = true } = {}) {
  const tables = loadTableFiles(dir);
  if (withUsers) {
    const users = await restoreUsers(supabase, dir);
    console.log(`users: ${users.created} created, ${users.total - users.created} already present or skipped`);
  }

  if (truncate) {
    console.warn(
      "DESTRUCTIVE: truncating public table data that exists in the backup before reload.",
    );
    const wipe = await truncatePublicData(supabase, tables);
    if (!wipe.ok) {
      console.error("truncate stalled; remaining tables:");
      for (const table of wipe.remaining) console.error(`  ${table.name}: ${table.error ?? "unknown"}`);
      throw new Error("truncate incomplete; aborting before upsert to avoid mixed state");
    }
  }

  const upsert = await upsertTables(supabase, tables);
  if (!upsert.ok) {
    console.error("upsert stalled; remaining tables:");
    for (const table of upsert.remaining) console.error(`  ${table.name}: ${table.error}`);
    throw new Error("restore incomplete");
  }
  return { tables: tables.length, rows: tables.reduce((sum, t) => sum + t.rows.length, 0) };
}

export function listLocalBackups() {
  if (!existsSync(BACKUPS_DIR)) return [];
  return readdirSync(BACKUPS_DIR)
    .filter((name) => name.startsWith("backup-"))
    .map((name) => {
      const path = join(BACKUPS_DIR, name);
      const manifestPath = join(path, "manifest.json");
      let taken_at = null;
      if (existsSync(manifestPath)) {
        try {
          taken_at = JSON.parse(readFileSync(manifestPath, "utf8")).taken_at ?? null;
        } catch {
          taken_at = null;
        }
      }
      return {
        name,
        path,
        mtime: statSync(path).mtimeMs,
        taken_at,
      };
    })
    .sort((a, b) => b.mtime - a.mtime);
}

export function resolveBackupDir(arg) {
  if (!arg || arg === "latest") {
    const latest = listLocalBackups()[0];
    if (!latest) throw new Error(`no backups under ${BACKUPS_DIR}`);
    return latest.path;
  }
  const asIs = resolve(arg);
  if (existsSync(asIs) && existsSync(join(asIs, "manifest.json"))) return asIs;
  const underBackups = join(BACKUPS_DIR, arg);
  if (existsSync(underBackups)) return underBackups;
  throw new Error(`backup not found: ${arg}`);
}

export function printPgDumpHint() {
  console.log(
    [
      "",
      "Optional SQL dump (if you have the DB password):",
      "  docker run --rm -e PGPASSWORD=<db-password> postgres:16 \\",
      '    pg_dump -h db.<ref>.supabase.co -p 5432 -U postgres -d postgres --schema=public \\',
      "    -Fc -f - > backups/pgdump-<stamp>.dump",
      "Or set SUPABASE_DB_URL and run pg_dump from a local Postgres client.",
      "This Node export is the supported Windows path (no pg_dump required).",
      "",
    ].join("\n"),
  );
}
