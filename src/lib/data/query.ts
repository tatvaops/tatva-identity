import { cache } from "react";
import { createServerSupabase } from "@/lib/supabase/server";
import { supabaseConfigured } from "@/lib/supabase/env";
import { mapPublicProfile } from "@/lib/data/mappers";
import { publicErrorMessage } from "@/lib/public-error";
import { isBootstrapAdminById, isPlatformAdminOpenToSignedIn } from "@/lib/admin/bootstrap";
import { ensureProfileForUser } from "@/lib/auth/ensure-profile";
import type { AuthContext, ListOptions, PublicProfile, QueryMeta } from "@/lib/types/identity";

export function emptyMeta(error: string | null = null): QueryMeta {
  return { configured: supabaseConfigured(), error };
}

/**
 * Who is making this request. Memoised per server render with React `cache()`,
 * so the layout, the page and every loader share one lookup instead of each
 * repeating the session check and three queries. Server actions and route
 * handlers run outside a render pass, where `cache()` does not memoise, so
 * mutations always see a fresh context. Nothing is shared between requests.
 */
export const getAuthContext = cache(async function getAuthContext(): Promise<AuthContext> {
  const configured = supabaseConfigured();
  const signedOut: AuthContext = {
    userId: null,
    profile: null,
    configured,
    isPlatformAdmin: false,
    unreadNotificationCount: 0,
  };
  const supabase = await createServerSupabase();
  if (!supabase) return signedOut;

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return signedOut;

  const [profileResult, unread, adminRow] = await Promise.all([
    supabase.from("public_profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", user.id)
      .is("read_at", null),
    supabase.from("platform_admins").select("profile_id").eq("profile_id", user.id).maybeSingle(),
  ]);

  // Drives the "Admin" navigation link only. The console itself re-checks with
  // the service role on every request (see lib/admin/access.ts). A handle match
  // is deliberately not enough here: handles bootstrap the first operator only.
  const isPlatformAdmin =
    isPlatformAdminOpenToSignedIn() || Boolean(adminRow.data?.profile_id) || isBootstrapAdminById(user.id);

  const profile =
    profileResult.error || !profileResult.data
      ? await ensureProfileForUser(supabase, user.id)
      : mapPublicProfile(profileResult.data);

  return {
    userId: user.id,
    profile,
    configured,
    isPlatformAdmin,
    unreadNotificationCount: unread.count ?? 0,
  };
});

export type ListResult<T> = { data: T[]; meta: QueryMeta; total?: number };
export type ItemResult<T> = { data: T | null; meta: QueryMeta };

export function listOk<T>(data: T[], total?: number): ListResult<T> {
  return { data, meta: emptyMeta(), total };
}

export function listFail<T>(message?: string): ListResult<T> {
  void message;
  return { data: [], meta: emptyMeta(publicErrorMessage()) };
}

export function itemOk<T>(data: T | null): ItemResult<T> {
  return { data, meta: emptyMeta() };
}

export function itemFail<T>(message?: string): ItemResult<T> {
  void message;
  return { data: null, meta: emptyMeta(publicErrorMessage()) };
}

export function unconfiguredList<T>(): ListResult<T> {
  return { data: [], meta: emptyMeta() };
}

export function unconfiguredItem<T>(): ItemResult<T> {
  return { data: null, meta: emptyMeta() };
}

export function pageRange(options: ListOptions = {}, fallbackSize?: number) {
  const pageSize = options.pageSize ?? fallbackSize;
  if (!pageSize) return null;
  const page = Math.max(1, options.page ?? 1);
  const from = (page - 1) * pageSize;
  return { from, to: from + pageSize - 1, page, pageSize };
}

export type { PublicProfile };
