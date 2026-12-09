/**
 * Apply a SQL file through the Supabase Management API (one statement batch).
 * Usage: node --env-file=.env.local scripts/apply-sql-file.mjs supabase/migrations/foo.sql
 */
import { readFileSync } from "node:fs";

const token = process.env.SUPABASE_ACCESS_TOKEN?.trim();
const ref = process.env.SUPABASE_PROJECT_REF?.trim() || "ridivwybxpmryutaublg";
const path = process.argv[2];
if (!token || !path) {
  console.error("Usage: node --env-file=.env.local scripts/apply-sql-file.mjs <path.sql>");
  process.exit(1);
}
const query = readFileSync(path, "utf8");
const response = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query }),
});
const json = await response.json();
if (!response.ok) {
  console.error(json.message || json.error || JSON.stringify(json).slice(0, 500));
  process.exit(1);
}
console.log("ok", path);