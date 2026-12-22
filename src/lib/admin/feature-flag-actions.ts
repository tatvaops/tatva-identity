"use server";

import { revalidatePath, updateTag } from "next/cache";
import { limitAction } from "@/lib/actions/notify";
import { fail, type ActionResult } from "@/lib/actions/shared";
import { requirePlatformAdminResult } from "@/lib/admin/access";
import { FEATURE_FLAGS_TAG } from "@/lib/features/flags";
import { FEATURE_REGISTRY, isKnownFeatureKey } from "@/lib/features/registry";
import { FEATURE_AREAS, type FeatureArea } from "@/lib/features/types";

const MISSING_TABLE = "Feature switches are not installed yet. Apply migration 20261214200000_platform_feature_flags.sql first.";

async function gated() {
  const gate = await requirePlatformAdminResult();
  if (!gate.ok) return gate;
  const actorId = gate.auth.ctx.userId;
  if (!actorId) return { ok: false as const, result: fail("This console is only for platform operators.") };
  const limited = await limitAction(`admin-write:${actorId}`, 120, 60_000);
  if (limited) return { ok: false as const, result: limited };
  return { ok: true as const, admin: gate.auth.admin, actorId };
}

/** The table or the console function is missing: the migration has not been applied. */
function isNotInstalled(error: { code?: string } | null) {
  return ["42P01", "PGRST205", "42883", "PGRST202"].includes(error?.code ?? "");
}

/**
 * Writes the switches and their audit row in one transaction
 * (console_set_feature_flags), so a change is never live without its audit
 * entry. The audit detail also records each key's registry default and the
 * stored values from before the change.
 */
async function write(keys: readonly string[], enabled: boolean, scope: { area?: FeatureArea }): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (keys.length === 0) return fail("Nothing to change.");
  const defaults = Object.fromEntries(
    FEATURE_REGISTRY.filter((feature) => keys.includes(feature.key)).map((feature) => [feature.key, feature.defaultEnabled !== false]),
  );
  const { error } = await gate.admin.rpc("console_set_feature_flags", {
    p_keys: [...keys],
    p_enabled: enabled,
    p_actor: gate.actorId,
    p_context: { scope: scope.area ? "area" : "feature", ...(scope.area ? { area: scope.area } : {}), defaults },
  });
  if (error) return fail(isNotInstalled(error) ? MISSING_TABLE : error.message);
  updateTag(FEATURE_FLAGS_TAG);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function adminSetFeatureEnabled(key: string, enabled: boolean): Promise<ActionResult> {
  if (!isKnownFeatureKey(key)) return fail("Unknown feature.");
  return write([key], enabled, {});
}

/** Every switch in an area except the sensitive ones (sign-in), which change one at a time. */
export async function adminSetFeatureAreaEnabled(area: string, enabled: boolean): Promise<ActionResult> {
  if (!(area in FEATURE_AREAS)) return fail("Unknown area.");
  const keys = FEATURE_REGISTRY.filter((feature) => feature.area === (area as FeatureArea) && !feature.sensitive).map((feature) => feature.key);
  return write(keys, enabled, { area: area as FeatureArea });
}
