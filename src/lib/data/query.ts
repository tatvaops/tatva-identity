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
 * Directory notice error: suppress when rows rendered (partial success), and when
 * the list is legitimately empty with no fetch error. True failures with zero
 * usable rows still surface once via QueryNotice.
 */
export function hardDirectoryError(meta: QueryMeta, rowCount: number): string | null {
  if (!meta.configured || !meta.error) return null;
  if (rowCount > 0) return null;
  return meta.error;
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
    unreadMessageCount: 0,
  };
  const supabase = await createServerSupabase();
  if (!supabase) return signedOut;

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return signedOut;

  const [profileResult, unread, adminRow, unreadMessages] = await Promise.all([
    supabase.from("public_profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", user.id)
      .is("read_at", null),
    supabase.from("platform_admins").select("profile_id").eq("profile_id", user.id).maybeSingle(),
    supabase.rpc("unread_message_counts"),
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
    unreadMessageCount: sumUnreadMessages(unreadMessages.data),
  };
});

function sumUnreadMessages(data: unknown) {
  if (!Array.isArray(data)) return 0;
  return data.reduce((sum, row) => {
    const unread = Number((row as { unread?: number | string }).unread);
    return sum + (Number.isFinite(unread) ? unread : 0);
  }, 0);
}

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

/** Not found (no record), as opposed to a failed query. */
export function itemMissing<T>(): ItemResult<T> {
  return { data: null, meta: emptyMeta() };
}

export function unconfiguredItem<T>(): ItemResult<T> {
  return { data: null, meta: emptyMeta() };
}

/** Largest page any list loader returns, whatever the caller asks for. */
export const MAX_PAGE_SIZE = 100;
/** Deepest page a directory serves; beyond it, narrow the filters instead. */
export const MAX_PAGE = 500;

export function pageRange(options: ListOptions = {}, fallbackSize?: number) {
  const requested = options.pageSize ?? fallbackSize;
  if (!requested) return null;
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(requested)));
  const page = Math.min(MAX_PAGE, Math.max(1, Math.floor(options.page ?? 1) || 1));
  const from = (page - 1) * pageSize;
  return { from, to: from + pageSize - 1, page, pageSize };
}

/** `?page=` from the URL: a positive integer, 1 for anything else. */
export function parsePageParam(raw: string | string[] | undefined | null): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !/^\d{1,6}$/.test(value.trim())) return 1;
  return Math.min(MAX_PAGE, Math.max(1, Number.parseInt(value.trim(), 10)));
}

/** Whether a page is followed by another, from the exact total when known. */
export function hasMorePages(input: { page: number; pageSize: number; total?: number | null; received: number }) {
  if (typeof input.total === "number") return input.page * input.pageSize < input.total && input.page < MAX_PAGE;
  return input.received >= input.pageSize && input.page < MAX_PAGE;
}

const UUID_SYNTAX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether Postgres would accept the value for a uuid column (any version). */
export function isUuidSyntax(value: unknown): value is string {
  return typeof value === "string" && UUID_SYNTAX.test(value);
}

export type { PublicProfile };
