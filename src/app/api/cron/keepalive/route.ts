import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { probeDatabase } from "@/lib/ops/health";
import { logEvent } from "@/lib/observability/log";

/**
 * Daily keep-alive, scheduled in vercel.json. Supabase pauses free-plan
 * projects after a week without activity; one real query a day prevents that.
 * Vercel Cron sends "Authorization: Bearer <CRON_SECRET>" when CRON_SECRET is
 * set, so other callers are refused.
 */
export const dynamic = "force-dynamic";

function authorised(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: NextRequest) {
  if (!authorised(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const database = await probeDatabase(10_000);
  const ok = database.reachable && database.error === null;
  logEvent(ok ? "info" : "error", "ops.keepalive", {
    reachable: database.reachable,
    latency_ms: database.latencyMs,
    error_kind: database.error,
  });
  return NextResponse.json({ ok, database }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
