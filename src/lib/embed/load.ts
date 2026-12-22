import { cache } from "react";
import { completedCheck } from "@/lib/domain/demo";
import { ORGANISATION_GRANTED_COLUMNS, ORGANISATION_SAFE_COLUMNS, mapOrganisation, mapPublicProfile } from "@/lib/data/mappers";
import { isMissingColumnError } from "@/lib/embed/load-errors";
import { embedCompanyFromOrganisation, embedPersonFromProfile, type EmbedSubject } from "@/lib/embed/subject";
import { createAnonSupabase } from "@/lib/supabase/anon";

/**
 * Loaders for the embeddable badge and card.
 *
 * These always read with the cookie-less anon client, never the viewer's
 * session: the output is cached by CDNs and shown on other sites, so it must be
 * exactly what an anonymous visitor may see. Row level security then hides
 * admin-hidden records and switched-off demonstration data, and the
 * public_profiles view applies each person's audience settings; such records
 * come back as "missing" and the routes answer 404.
 */

export type EmbedLoad =
  | { status: "ok"; subject: EmbedSubject }
  | { status: "missing" }
  /** Not configured, or the read failed: answer 503, never a wrong badge. */
  | { status: "unavailable" };

const HANDLE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,159}$/;

export function isEmbedHandle(value: string): boolean {
  return HANDLE.test(value);
}

export function isEmbedSlug(value: string): boolean {
  return SLUG.test(value);
}

export const loadEmbedPerson = cache(async function loadEmbedPerson(handle: string): Promise<EmbedLoad> {
  if (!isEmbedHandle(handle)) return { status: "missing" };
  const supabase = createAnonSupabase();
  if (!supabase) return { status: "unavailable" };
  try {
    const direct = await supabase.from("public_profiles").select("*").eq("handle", handle).maybeSingle();
    if (direct.error) return { status: "unavailable" };
    if (direct.data) return { status: "ok", subject: embedPersonFromProfile(mapPublicProfile(direct.data)) };

    // A badge placed before a handle change keeps working: follow the rename.
    const resolved = await supabase.rpc("identity_resolve_handle", { p_handle: handle });
    const id = typeof resolved.data === "string" ? resolved.data : null;
    if (resolved.error || !id) return { status: "missing" };
    const moved = await supabase.from("public_profiles").select("*").eq("id", id).maybeSingle();
    if (moved.error) return { status: "unavailable" };
    if (!moved.data) return { status: "missing" };
    return { status: "ok", subject: embedPersonFromProfile(mapPublicProfile(moved.data)) };
  } catch {
    return { status: "unavailable" };
  }
});

export const loadEmbedCompany = cache(async function loadEmbedCompany(slug: string): Promise<EmbedLoad> {
  if (!isEmbedSlug(slug)) return { status: "missing" };
  const supabase = createAnonSupabase();
  if (!supabase) return { status: "unavailable" };
  try {
    const full = await supabase.from("organisations").select(ORGANISATION_GRANTED_COLUMNS).eq("slug", slug).maybeSingle();
    // Only an older database without the brand columns may fall back to the base set, which carries no
    // verification flags. Any other failure is "unavailable": never a downgraded badge that then gets cached.
    if (full.error && !isMissingColumnError(full.error)) return { status: "unavailable" };
    const fallback = full.error
      ? await supabase.from("organisations").select(ORGANISATION_SAFE_COLUMNS).eq("slug", slug).maybeSingle()
      : null;
    if (full.error && fallback?.error) return { status: "unavailable" };
    const row = (full.error ? fallback?.data : full.data) as Record<string, unknown> | null | undefined;
    if (!row) return { status: "missing" };
    const organisation = mapOrganisation(row as Parameters<typeof mapOrganisation>[0], null);
    return {
      status: "ok",
      subject: embedCompanyFromOrganisation(organisation, {
        gstVerified: completedCheck(organisation.id, row.gst_verified),
        kycVerified: completedCheck(organisation.id, row.kyc_verified),
      }),
    };
  } catch {
    return { status: "unavailable" };
  }
});
