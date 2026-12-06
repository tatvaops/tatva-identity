#!/usr/bin/env node
// Compare two catalog snapshots (see catalog-snapshot.mjs).
//
//   node tests/db/catalog-diff.mjs expected.json actual.json
//
// "expected" is normally the local database built from this repository's
// migrations; "actual" is a staging or live project. Exits 1 when they differ.
//
// Expression text (policy conditions, view bodies, index definitions) is
// compared after whitespace normalisation. Different PostgreSQL major versions
// can print the same expression slightly differently, so read a reported
// difference before assuming it is real drift.
import { readFileSync } from "node:fs";

const [expectedPath, actualPath] = process.argv.slice(2);
if (!expectedPath || !actualPath) {
  console.error("usage: node tests/db/catalog-diff.mjs <expected.json> <actual.json>");
  process.exit(2);
}

const expected = JSON.parse(readFileSync(expectedPath, "utf8"));
const actual = JSON.parse(readFileSync(actualPath, "utf8"));
const squash = (value) => (value == null ? "" : String(value).replace(/\s+/g, " ").trim());

let differences = 0;
function section(title, lines) {
  if (lines.length === 0) return;
  differences += lines.length;
  console.log(`\n## ${title} (${lines.length})`);
  for (const line of lines) console.log(`  ${line}`);
}

/** Compare two row lists by key; `describe` turns a row into the text that must match. */
function compare(title, key, describe, expectedRows, actualRows) {
  if (!Array.isArray(expectedRows) || !Array.isArray(actualRows)) {
    section(title, [`not comparable: one side has no data for this section`]);
    return;
  }
  const left = new Map(expectedRows.map((row) => [key(row), row]));
  const right = new Map(actualRows.map((row) => [key(row), row]));
  const lines = [];
  for (const [id, row] of left) {
    if (!right.has(id)) lines.push(`MISSING in actual   ${id}`);
    else if (squash(describe(row)) !== squash(describe(right.get(id)))) {
      lines.push(`DIFFERENT           ${id}`);
      lines.push(`    expected: ${squash(describe(row)).slice(0, 400)}`);
      lines.push(`    actual:   ${squash(describe(right.get(id))).slice(0, 400)}`);
    }
  }
  for (const id of right.keys()) if (!left.has(id)) lines.push(`EXTRA in actual     ${id}`);
  section(title, lines);
}

console.log(`expected: ${expectedPath} (${expected.source}, PostgreSQL ${expected.server?.[0]?.version})`);
console.log(`actual:   ${actualPath} (${actual.source}, PostgreSQL ${actual.server?.[0]?.version})`);

compare("Tables and row level security", (r) => r.name, (r) => `rls=${r.rls} force=${r.force_rls}`, expected.tables, actual.tables);
compare(
  "Columns",
  (r) => `${r.table_name}.${r.column_name}`,
  (r) => `${r.data_type} nullable=${r.is_nullable} default=${r.column_default ?? ""}`,
  expected.columns,
  actual.columns,
);
compare("Views", (r) => r.name, (r) => `${r.options} ${r.definition}`, expected.views, actual.views);
compare(
  "Policies",
  (r) => `${r.schemaname}.${r.tablename} "${r.policyname}"`,
  (r) => `${r.cmd} roles=${r.roles} ${r.permissive} using=${r.qual ?? ""} check=${r.with_check ?? ""}`,
  expected.policies,
  actual.policies,
);
compare("Table grants (anon / authenticated / PUBLIC)", (r) => `${r.table_name} -> ${r.grantee}`, (r) => r.privileges, expected.table_grants, actual.table_grants);
compare(
  "Column grants (anon / authenticated / PUBLIC)",
  (r) => `${r.table_name} -> ${r.grantee} ${r.privilege_type}`,
  (r) => r.columns,
  expected.column_grants,
  actual.column_grants,
);
compare(
  "Functions (definition, security mode, who may execute)",
  (r) => `${r.name}(${r.args})`,
  (r) => `definer=${r.security_definer} config=${r.config} anon=${r.anon_execute} authenticated=${r.authenticated_execute} body=${r.body_md5}`,
  expected.functions,
  actual.functions,
);
compare("Indexes", (r) => `${r.tablename}.${r.indexname}`, (r) => r.indexdef, expected.indexes, actual.indexes);
compare("Constraints", (r) => `${r.table_name}.${r.name}`, (r) => `${r.type} ${r.definition}`, expected.constraints, actual.constraints);
compare(
  "Triggers",
  (r) => `${r.schema}.${r.table_name}.${r.trigger_name}`,
  (r) => `${r.action_timing} ${r.events} ${r.action_statement}`,
  expected.triggers,
  actual.triggers,
);
compare(
  "Storage buckets",
  (r) => r.id,
  (r) => `public=${r.public} limit=${r.file_size_limit} types=${[...(r.allowed_mime_types ?? [])].sort().join(",")}`,
  expected.buckets,
  actual.buckets,
);
compare(
  "Default privileges",
  (r) => `${r.for_role} in ${r.schema} on ${r.objtype}`,
  (r) => r.acl,
  expected.default_acl,
  actual.default_acl,
);

console.log("\n## Facts about the actual database");
for (const key of ["migration_history", "operator_count", "demo_flag", "seed_manifest_count", "accounts_with_password"]) {
  const value = actual[key];
  if (key === "migration_history" && Array.isArray(value)) {
    console.log(`  migration_history: ${value.length} versions recorded (${value.map((row) => row.version).join(", ") || "none"})`);
  } else {
    console.log(`  ${key}: ${JSON.stringify(value)}`);
  }
}

console.log(differences === 0 ? "\nNo differences." : `\n${differences} difference line(s). Review before applying migrations.`);
process.exit(differences === 0 ? 0 : 1);
