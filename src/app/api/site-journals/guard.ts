import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/data/query";

/**
 * Write endpoints need a signed-in caller. Returns the response to send when
 * there is none (401, or 503 when Supabase is not configured), otherwise null.
 */
export async function requireSignedInResponse(): Promise<NextResponse | null> {
  const ctx = await getAuthContext();
  if (!ctx.configured) return NextResponse.json({ error: "Site journals are unavailable right now." }, { status: 503 });
  if (!ctx.userId) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  return null;
}
