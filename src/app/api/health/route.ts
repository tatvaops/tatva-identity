import { NextResponse } from "next/server";
import { probeDatabase } from "@/lib/ops/health";
import { serviceRoleKeyStatus, sessionsConfigured } from "@/lib/supabase/env";

/**
 * Health check for uptime monitors (UptimeRobot, Better Stack, Vercel checks).
 * 200 when the app and the database answer, 503 otherwise. Reveals only
 * booleans, latency and which case holds for the service-role key (sessionKey);
 * never configuration values or data.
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
      // The same check that pauses sign-in: false means the sign-in page says it isn't set up and sends no code.
      sessionConfigured: sessionsConfigured(),
      // "ok", "missing", "not_a_jwt", "other_project" or "not_service_role": the case, never the key.
      sessionKey: serviceRoleKeyStatus(),
    },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
