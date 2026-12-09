/**
 * Run a read-only SQL query via Supabase Management API.
 * Usage: node --env-file=.env.local scripts/db-query.mjs "select 1"
 */
const token = process.env.SUPABASE_ACCESS_TOKEN?.trim();
const ref = process.env.SUPABASE_PROJECT_REF?.trim() || "ridivwybxpmryutaublg";
const query = process.argv[2];
if (!token || !query) {
  console.error("Usage: node --env-file=.env.local scripts/db-query.mjs \"<sql>\"");
  process.exit(1);
}
const response = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query }),
});
const json = await response.json();
if (!response.ok) {
  console.error(json.message || json.error || response.status);
  process.exit(1);
}
console.log(JSON.stringify(json, null, 2));