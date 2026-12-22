"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ACTION_LIMITS } from "@/lib/actions/action-guards";
import { limitAction, trackEvent } from "@/lib/actions/notify";
import { fail, requireUser, type ActionResult } from "@/lib/actions/shared";
import { openingAlertsReady } from "@/lib/data/opening-alerts";
import { isUuidSyntax } from "@/lib/data/query";
import { alertSaveErrorMessage, OPENING_ALERTS_PATH, parseOpeningAlertInput } from "@/lib/domain/opening-alerts";

/**
 * Job and gig alerts. Every write goes through the member's own Supabase
 * client: row level security keeps each member to their own alerts, and the
 * guard trigger refuses a sixth one. No service role anywhere.
 */

const NOT_AVAILABLE = "Job alerts are not available yet.";
const GONE = "That alert is no longer available.";

type Writer = { supabase: SupabaseClient; userId: string };

async function writer(): Promise<Writer | { error: string }> {
  if (!(await openingAlertsReady())) return { error: NOT_AVAILABLE };
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return { error: auth.error ?? "Sign in to continue." };
  // Saves, pauses and deletes together, per member per hour.
  const limited = await limitAction(
    `opening-alert:${auth.ctx.userId}`,
    ACTION_LIMITS.openingAlert.max,
    ACTION_LIMITS.openingAlert.windowMs,
  );
  if (limited && !limited.ok) return { error: limited.error };
  return { supabase: auth.supabase, userId: auth.ctx.userId };
}

/** Saves an alert from the sheet or the New alert card. */
export async function createOpeningAlert(input: unknown): Promise<ActionResult> {
  const parsed = parseOpeningAlertInput(input);
  if (!parsed.ok) return fail(parsed.error);
  const w = await writer();
  if ("error" in w) return fail(w.error);
  const alert = parsed.value;
  const { data, error } = await w.supabase
    .from("opening_alerts")
    .insert({
      profile_id: w.userId,
      kind: alert.kind,
      keyword: alert.keyword,
      keyword_stems: alert.keywordStems,
      place: alert.place,
      place_norm: alert.placeNorm,
      employment_type: alert.employmentType,
    })
    .select("id")
    .single();
  if (error) return fail(alertSaveErrorMessage(error) ?? error.message);
  if (!data) return fail("Couldn't save that alert. Try again.");
  const id = String(data.id);
  await trackEvent(w.supabase, "opening_alert_created", "opening_alert", id);
  revalidatePath(OPENING_ALERTS_PATH);
  return { ok: true, id };
}

/** Pauses an alert (no notifications, kept for later) or turns it back on. */
export async function setOpeningAlertPaused(id: unknown, paused: unknown): Promise<ActionResult> {
  if (typeof id !== "string" || !isUuidSyntax(id) || typeof paused !== "boolean") return fail(GONE);
  const w = await writer();
  if ("error" in w) return fail(w.error);
  const { data, error } = await w.supabase.from("opening_alerts").update({ paused }).eq("id", id).select("id");
  if (error) return fail(error.message);
  if (!data || data.length === 0) return fail(GONE);
  revalidatePath(OPENING_ALERTS_PATH);
  return { ok: true, id };
}

/** Deletes an alert. Its past matches stay on /jobs/alerts. */
export async function deleteOpeningAlert(id: unknown): Promise<ActionResult> {
  if (typeof id !== "string" || !isUuidSyntax(id)) return fail(GONE);
  const w = await writer();
  if ("error" in w) return fail(w.error);
  const { data, error } = await w.supabase.from("opening_alerts").delete().eq("id", id).select("id");
  if (error) return fail(error.message);
  if (!data || data.length === 0) return fail(GONE);
  revalidatePath(OPENING_ALERTS_PATH);
  return { ok: true, id };
}
