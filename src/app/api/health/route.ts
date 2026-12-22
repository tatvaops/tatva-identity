import { NextResponse } from "next/server";
import { probeDatabase } from "@/lib/ops/health";
import { createAdminSupabase } from "@/lib/supabase/admin";

/**
 * Health check for uptime monitors (UptimeRobot, Better Stack, Vercel checks).
 * 200 when the app and the database answer, 503 otherwise. Reveals only
 * booleans and latency; never configuration values or data.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const database = await probeDatabase();
  const ok = database.configured && database.reachable && database.error === null;
  return NextResponse.json(
    {
      status: ok ? "ok" : "degraded",
      database: { reachable: database.reachable, latencyMs: database.latencyMs, error: database.error },
      region: process.env.VERCEL_REGION ?? null,
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
      sessionConfigured: Boolean(createAdminSupabase()),
    },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
