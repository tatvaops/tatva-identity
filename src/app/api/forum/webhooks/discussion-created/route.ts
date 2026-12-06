import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { isForumEntityType } from "@/lib/domain/identiti-routes";
import { hashCredential } from "@/lib/domain/forum-token";
import { isValidThreadSlug, isVantageThreadUrl } from "@/lib/domain/forum";
import { rateLimit } from "@/lib/auth/rate-limit";
import { errorFields, logEvent } from "@/lib/observability/log";
import { z } from "zod";
import { forumMappingPatch } from "./mapping-patch";

const webhookSchema = z.object({
  entity_type: z.string().max(40),
  entity_id: z.uuid(),
  forum_hub_id: z.string().max(120).optional().nullable(),
  forum_thread_id: z.string().max(120).optional().nullable(),
  thread_slug: z
    .string()
    .trim()
    .max(200)
    .refine((value) => value === "" || isValidThreadSlug(value), "Invalid thread slug")
    .optional()
    .nullable(),
  // Only Vantage Forums URLs may be stored: /forum/go redirects to them.
  canonical_url: z
    .url()
    .max(2000)
    .refine((value) => isVantageThreadUrl(value), "canonical_url must be on the Vantage Forums origin")
    .optional()
    .nullable(),
});

function bearer(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

function sameSecret(provided: string, expected: string) {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

/** Returns a stable, non-secret rate-limit bucket id for the caller, or null when unauthorised. */
async function authorizedBucket(token: string): Promise<string | null> {
  const write = process.env.VANTAGE_FORUM_WRITE_TOKEN?.trim() ?? "";
  if (write && sameSecret(token, write)) return "env-write-token";
  const admin = createAdminSupabase();
  if (!admin || !token) return null;
  const hashed = hashCredential(token);
  const { data } = await admin
    .from("api_credentials")
    .select("id, scopes, revoked_at, expires_at")
    .eq("token_hash", hashed)
    .maybeSingle();
  if (!data || data.revoked_at) return null;
  if (data.expires_at && new Date(data.expires_at).getTime() < Date.now()) return null;
  if (!(data.scopes ?? []).includes("forum:links:create")) return null;
  await admin.from("api_credentials").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  return `credential:${data.id}`;
}

export async function POST(request: Request) {
  // Authenticate first: unauthenticated traffic must not drain a legitimate caller's budget.
  const bucket = await authorizedBucket(bearer(request));
  if (!bucket) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = await rateLimit({ key: `forum-webhook:${bucket}`, max: 120, windowMs: 60_000 });
  if (!limited.ok) {
    logEvent("warn", "forum.webhook_rate_limited", { bucket });
    return NextResponse.json(
      { error: "Too many webhook requests" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = webhookSchema.safeParse(rawBody);
  if (!parsed.success || !isForumEntityType(parsed.data?.entity_type ?? "")) {
    return NextResponse.json({ error: "Invalid forum mapping payload" }, { status: 400 });
  }
  const body = parsed.data;
  const admin = createAdminSupabase();
  if (!admin) return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  const existing = await admin
    .from("forum_entity_links")
    .select("id, thread_slug, canonical_url")
    .eq("entity_type", body.entity_type)
    .eq("entity_id", body.entity_id)
    .maybeSingle();
  if (existing.error) {
    logEvent("error", "forum.webhook_lookup_failed", errorFields(existing.error));
    return NextResponse.json({ error: "Could not save mapping" }, { status: 503 });
  }
  // Only fields present in the payload are written, so a partial delivery cannot erase a mapping.
  const patch = forumMappingPatch(body, existing.data);
  const { error } = existing.data
    ? await admin.from("forum_entity_links").update(patch).eq("id", existing.data.id)
    : await admin.from("forum_entity_links").insert({
        entity_type: body.entity_type,
        entity_id: body.entity_id,
        ...patch,
      });
  if (error) {
    logEvent("error", "forum.webhook_save_failed", errorFields(error));
    return NextResponse.json({ error: "Could not save mapping" }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
