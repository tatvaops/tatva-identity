import type { NextRequest } from "next/server";
import { clientIp, rateLimit } from "@/lib/auth/rate-limit";
import { getSearchDiscovery } from "@/lib/data/discovery";
import { logEvent } from "@/lib/observability/log";
import { discoveryCacheControl } from "./cache-policy";

export async function GET(request: NextRequest) {
  const limited = await rateLimit({ key: `search-discover:ip:${clientIp(request.headers)}`, max: 60, windowMs: 60_000 });
  if (!limited.ok) {
    logEvent("warn", "search.discover_rate_limited");
    return Response.json(
      { error: "Too many requests. Wait a moment." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec), "Cache-Control": "no-store" } },
    );
  }

  const data = await getSearchDiscovery();
  const cacheControl = discoveryCacheControl(request.cookies.getAll().map((cookie) => cookie.name));
  return Response.json(data, { headers: { "Cache-Control": cacheControl } });
}
