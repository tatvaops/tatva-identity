/** Reload PostgREST schema cache after creating RPCs. */
import { readFileSync } from "node:fs";

const token = process.env.SUPABASE_ACCESS_TOKEN?.trim();
const ref = process.env.SUPABASE_PROJECT_REF?.trim() || "ridivwybxpmryutaublg";
const query = "notify pgrst, 'reload schema';";
const response = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query }),
});
const json = await response.json();
if (!response.ok) {
  console.error(json.message || json.error);
  process.exit(1);
}
console.log("postgrest reload requested");