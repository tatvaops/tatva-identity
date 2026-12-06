import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { fail, requireUser, type ActionResult } from "@/lib/actions/shared";
import {
  isBootstrapAdminById,
  isBootstrapAdminByHandle,
  isPlatformAdminOpenToSignedIn,
  mayBootstrapOperator,
} from "@/lib/admin/bootstrap";

export {
  bootstrapAdminHandles,
  bootstrapAdminUserIds,
  isBootstrapAdminByHandle,
  isBootstrapAdminById,
  isPlatformAdminOpenIgnored,
  isPlatformAdminOpenToSignedIn,
} from "@/lib/admin/bootstrap";

type AdminClient = NonNullable<ReturnType<typeof createAdminSupabase>>;

/**
 * True when this person may use the console. Fails closed: any lookup error,
 * missing service role, or unlisted account is a refusal.
 *
 * An existing `platform_admins` row always wins. Otherwise the person is
 * inserted only if the bootstrap rules in `bootstrap.ts` allow it, and that
 * first entry is written to the audit log.
 */
export async function ensurePlatformAdminRecord(userId: string, handle: string | null) {
  if (isPlatformAdminOpenToSignedIn()) return true;
  const admin = createAdminSupabase();
  if (!admin) return false;

  const existing = await admin.from("platform_admins").select("profile_id").eq("profile_id", userId).maybeSingle();
  if (existing.error) return false;
  if (existing.data?.profile_id) return true;

  const listedById = isBootstrapAdminById(userId);
  if (!listedById && !isBootstrapAdminByHandle(handle)) return false;

  // A handle only bootstraps the first operator, so the current count matters for handle matches.
  let existingOperatorCount: number | null = null;
  if (!listedById) {
    const counted = await admin.from("platform_admins").select("profile_id", { count: "exact", head: true });
    existingOperatorCount = counted.error ? null : (counted.count ?? null);
  }
  if (!mayBootstrapOperator({ userId, handle, existingOperatorCount })) return false;

  const inserted = await admin.from("platform_admins").insert({ profile_id: userId, granted_by: userId });
  if (inserted.error) {
    // Lost a race with another request for the same person: the row exists, which is what we wanted.
    const retry = await admin.from("platform_admins").select("profile_id").eq("profile_id", userId).maybeSingle();
    return Boolean(retry.data?.profile_id);
  }
  await recordBootstrap(admin, userId, listedById ? "bootstrap_operator_by_id" : "bootstrap_operator_by_handle");
  return true;
}

async function recordBootstrap(admin: AdminClient, userId: string, action: string) {
  await admin.from("audit_logs").insert({
    actor_id: userId,
    action,
    entity_kind: "profile",
    entity_id: userId,
  });
}

async function resolvePlatformAdmin() {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId || !auth.ctx.profile) {
    return { ...auth, admin: null as ReturnType<typeof createAdminSupabase>, denied: true as const };
  }
  const admin = createAdminSupabase();
  if (!admin) {
    return { error: "Admin database access is not configured." as const, supabase: auth.supabase, ctx: auth.ctx, admin: null, denied: true as const };
  }
  const ok = await ensurePlatformAdminRecord(auth.ctx.userId, auth.ctx.profile.handle);
  if (!ok) {
    return { ...auth, admin: null, denied: true as const };
  }
  return { error: null, supabase: auth.supabase, ctx: auth.ctx, admin, denied: false as const };
}

/**
 * The operator gate. Memoised per request (React cache), so the layout, the page
 * and every loader on one render share a single lookup. Outside a render (server
 * actions) it simply runs.
 */
export const requirePlatformAdmin = cache(resolvePlatformAdmin);

/**
 * Page-level gate for every app/admin page (admin-console-security-16). The
 * layout gate alone is not enough: the App Router renders a page segment
 * independently of what its layout returns, so a page must refuse on its own
 * before any loader runs. Signed-out visitors go to sign-in; signed-in people
 * who are not operators get a 404.
 */
export async function requireOperatorPage(nextPath = "/admin") {
  const auth = await requirePlatformAdmin();
  if (!auth.ctx.userId || !auth.ctx.profile) {
    redirect(`/auth/sign-in?next=${encodeURIComponent(nextPath.startsWith("/admin") ? nextPath : "/admin")}`);
  }
  if (auth.denied || !auth.admin) notFound();
  return auth;
}

export async function requirePlatformAdminResult(): Promise<
  | { ok: true; auth: Awaited<ReturnType<typeof requirePlatformAdmin>> & { denied: false; admin: NonNullable<ReturnType<typeof createAdminSupabase>> } }
  | { ok: false; result: ActionResult }
> {
  const auth = await requirePlatformAdmin();
  if (auth.error) return { ok: false, result: fail(auth.error) };
  if (auth.denied || !auth.admin || !auth.ctx.userId) {
    return { ok: false, result: fail("This console is only for platform operators.") };
  }
  return { ok: true, auth: auth as Awaited<ReturnType<typeof requirePlatformAdmin>> & { denied: false; admin: NonNullable<ReturnType<typeof createAdminSupabase>> } };
}
