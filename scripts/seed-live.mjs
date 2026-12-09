/**
 * One-shot: run demonstration seed RPCs against the configured Supabase project.
 * Usage: node --env-file=.env.local scripts/seed-live.mjs
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const steps = [
  "seed_demo_data",
  "seed_identiti_marketplace",
  "seed_identiti_media_connect",
  "seed_identiti_network",
];

for (const name of steps) {
  process.stdout.write(`${name}… `);
  const { error } = await admin.rpc(name);
  if (error) {
    // Network seed may not be applied yet; marketplace media connect may be optional.
    console.log(`SKIP/FAIL: ${error.message}`);
  } else {
    console.log("ok");
  }
}

const { data: enabled, error: settingsError } = await admin
  .from("platform_settings")
  .update({ seed_data_enabled: true })
  .eq("id", 1)
  .select("seed_data_enabled")
  .maybeSingle();

if (settingsError) {
  console.log(`seed_data_enabled: ${settingsError.message}`);
} else {
  console.log(`seed_data_enabled: ${enabled?.seed_data_enabled}`);
}

const report = await admin.rpc("seed_quality_report");
if (report.error) {
  console.log(`seed_quality_report: ${report.error.message}`);
} else {
  console.log("seed_quality_report:", JSON.stringify(report.data, null, 2));
}

console.log("done");
