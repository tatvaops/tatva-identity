import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/data/query";
import { isCrossSiteWrite, isJsonRequest } from "./http";

/**
 * Write endpoints need a same-site request from a signed-in caller. Returns the
 * response to send when that is not the case (403 cross-site, 415 when a JSON
 * body is expected but not declared, 401 signed out, 503 when Supabase is not
 * configured), otherwise null.
 */
export async function requireSignedInResponse(
  request: Request,
  options: { json?: boolean } = {},
): Promise<NextResponse | null> {
  if (isCrossSiteWrite(request)) return NextResponse.json({ error: "Cross-site requests are not accepted." }, { status: 403 });
  if (options.json && !isJsonRequest(request)) {
    return NextResponse.json({ error: "Send the body as application/json." }, { status: 415 });
  }
  const ctx = await getAuthContext();
  if (!ctx.configured) return NextResponse.json({ error: "Site journals are unavailable right now." }, { status: 503 });
  if (!ctx.userId) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  return null;
}
