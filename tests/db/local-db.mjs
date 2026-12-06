#!/usr/bin/env node
// Local test database for IDENTITI.
//
// Builds a throwaway PostgreSQL database from supabase/migrations/*.sql so that
// Row Level Security, grants, triggers and RPCs can be tested for real without
// touching a Supabase project. See tests/db/README.md.
//
//   node tests/db/local-db.mjs init                 create the private cluster (first run only)
//   node tests/db/local-db.mjs serve                run PostgreSQL in the foreground (Ctrl+C to stop)
//   node tests/db/local-db.mjs reset [--grants=classic|none] [--db=name] [--through=prefix] [--extra=file.sql]
//                                              drop + recreate the database, apply shim + migrations
//                                              --through=20260908180000  stop after migrations up to that prefix
//                                              --extra=path.sql          then apply this file (repeatable)
//   node tests/db/local-db.mjs status               show what is applied
//   node tests/db/local-db.mjs url                  print the connection string
//
// Requires the PostgreSQL client and server binaries (initdb, postgres, psql) on
// PATH, or PG_BIN pointing at their directory. Everything listens on 127.0.0.1.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const cache = join(repo, "tests", ".cache");
const dataDir = process.env.STACK_PGDATA ?? join(cache, "pgdata");
const port = process.env.STACK_PGPORT ?? "54329";
const host = "127.0.0.1";
const migrationsDir = join(repo, "supabase", "migrations");

const args = process.argv.slice(2);
const command = args[0];
const flag = (name, fallback) => {
  const hit = args.find((arg) => arg.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const flags = (name) => args.filter((arg) => arg.startsWith(`--${name}=`)).map((arg) => arg.slice(name.length + 3));
const database = flag("db", process.env.STACK_PGDATABASE ?? "identiti");
if (!/^[a-z_][a-z0-9_]*$/.test(database)) {
  console.error("--db must be a plain lowercase identifier");
  process.exit(2);
}

function bin(name) {
  const dir = process.env.PG_BIN;
  const exe = process.platform === "win32" ? `${name}.exe` : name;
  return dir ? join(dir, exe) : name;
}

function run(name, argv, options = {}) {
  const result = spawnSync(bin(name), argv, {
    encoding: "utf8",
    env: { ...process.env, PGHOST: host, PGPORT: port, PGUSER: "postgres" },
    ...options,
  });
  if (result.error) {
    throw new Error(`Could not run ${name}. Is PostgreSQL on PATH (or PG_BIN set)? ${result.error.message}`);
  }
  return result;
}

function psql(db, argv) {
  return run("psql", ["-d", db, "-v", "ON_ERROR_STOP=1", "-q", "-X", ...argv]);
}

function query(db, sql) {
  const result = psql(db, ["-At", "-c", sql]);
  if (result.status !== 0) throw new Error(result.stderr.trim() || `query failed: ${sql}`);
  return result.stdout.trim();
}

function ready() {
  return run("pg_isready", ["-h", host, "-p", port, "-q"]).status === 0;
}

function requireServer() {
  if (!ready()) {
    console.error(
      `PostgreSQL is not accepting connections on ${host}:${port}.\n` +
        `Start it in another terminal with:  node tests/db/local-db.mjs serve`,
    );
    process.exit(1);
  }
}

function init() {
  if (existsSync(join(dataDir, "PG_VERSION"))) {
    console.log(`Cluster already initialised at ${dataDir}`);
    return;
  }
  mkdirSync(cache, { recursive: true });
  // Trust authentication is acceptable here only because the cluster is a
  // throwaway test fixture bound to loopback and holds no real data.
  const result = run("initdb", ["-D", dataDir, "-U", "postgres", "-A", "trust", "--encoding=UTF8", "--locale=C"]);
  if (result.status !== 0) {
    console.error(result.stdout, result.stderr);
    process.exit(result.status ?? 1);
  }
  console.log(`Initialised private test cluster at ${dataDir}`);
}

function serve() {
  init();
  const child = spawn(
    bin("postgres"),
    [
      "-D", dataDir,
      "-p", port,
      "-c", `listen_addresses=${host}`,
      "-c", "max_connections=60",
      "-c", "shared_buffers=64MB",
      // Durability is irrelevant for disposable fixtures; this keeps resets fast.
      "-c", "fsync=off",
      "-c", "synchronous_commit=off",
      "-c", "full_page_writes=off",
    ],
    { stdio: "inherit" },
  );
  const stop = () => child.kill("SIGINT");
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  child.on("exit", (code) => process.exit(code ?? 0));
}

function migrationFiles() {
  return readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort();
}

function reset() {
  requireServer();
  const grants = flag("grants", process.env.STACK_DEFAULT_GRANTS ?? "classic");
  if (!["classic", "none"].includes(grants)) {
    console.error("--grants must be classic or none");
    process.exit(2);
  }
  const started = Date.now();
  query(
    "postgres",
    `select pg_terminate_backend(pid) from pg_stat_activity where datname = '${database}' and pid <> pg_backend_pid()`,
  );
  query("postgres", `drop database if exists "${database}"`);
  query("postgres", `create database "${database}"`);

  const shim = psql(database, ["-v", `default_grants=${grants}`, "-f", join(here, "shim.sql")]);
  if (shim.status !== 0) {
    console.error(`shim.sql failed:\n${shim.stderr}`);
    process.exit(1);
  }

  const through = flag("through", null);
  const files = migrationFiles()
    .filter((name) => !through || name.slice(0, through.length) <= through)
    .map((name) => ({ name, path: join(migrationsDir, name) }))
    .concat(flags("extra").map((extra) => ({ name: `extra:${extra}`, path: resolve(process.cwd(), extra) })));
  for (const { name, path } of files) {
    // One transaction per file, like the Supabase CLI: a failing statement rolls
    // the whole file back and stops the run.
    const applied = psql(database, ["--single-transaction", "-f", path]);
    if (applied.status !== 0) {
      const error = applied.stderr
        .split(/\r?\n/)
        .filter((line) => line && !/NOTICE/.test(line))
        .slice(-8)
        .join("\n");
      console.error(`FAILED  ${name}\n${error}`);
      process.exit(1);
    }
    query(database, `insert into stack.applied_migrations (filename) values ('${name.replace(/'/g, "''")}')`);
    console.log(`applied ${name}`);
  }
  console.log(
    `\nDatabase "${database}" rebuilt from ${files.length} migrations in ${((Date.now() - started) / 1000).toFixed(1)}s ` +
      `(default grants: ${grants}).`,
  );
  status();
}

function status() {
  requireServer();
  const exists = query("postgres", `select count(*) from pg_database where datname = '${database}'`) === "1";
  if (!exists) {
    console.log(`Database "${database}" does not exist yet. Run: node tests/db/local-db.mjs reset`);
    return;
  }
  const line = query(
    database,
    `select format('%s migrations, %s tables, %s policies, %s functions, %s tables without RLS',
       (select count(*) from stack.applied_migrations),
       (select count(*) from pg_tables where schemaname = 'public'),
       (select count(*) from pg_policies where schemaname in ('public', 'storage')),
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'),
       (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity))`,
  );
  console.log(`${host}:${port}/${database}: ${line}`);
}

switch (command) {
  case "init":
    init();
    break;
  case "serve":
    serve();
    break;
  case "reset":
    reset();
    break;
  case "status":
    status();
    break;
  case "url":
    console.log(`postgres://postgres@${host}:${port}/${database}`);
    break;
  default:
    console.error(
      "usage: node tests/db/local-db.mjs <init|serve|reset|status|url> [--grants=classic|none] [--db=name] [--through=prefix] [--extra=file.sql]",
    );
    process.exit(2);
}
