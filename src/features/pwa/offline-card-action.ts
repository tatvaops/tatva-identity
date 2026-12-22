"use server";

import { offlineCardPayload, type OfflineCardLoad } from "@/features/pwa/offline-card";
import { PWA_FLAGS } from "@/features/pwa/constants";
import { mapPublicProfile } from "@/lib/data/mappers";
import { applyProfilePrivacy, publicViewer } from "@/lib/domain/visibility";
import { isFeatureEnabled } from "@/lib/features/flags";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";
import { publicMediaUrl } from "@/lib/media/public-url";
import { createAnonSupabase } from "@/lib/supabase/anon";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * The signed-in member's own passport card, as anyone may see it, for saving
 * on their phone. Nothing is written anywhere.
 *
 * The session only says whose card it is. The card itself is read through the
 * cookie-less anon client, the same way the gate check reads a passport, so it
 * holds exactly what a stranger sees: an admin-hidden, blocked or switched-off
 * record is not returned at all (the owner's own session could still read it),
 * and the location rules for an anonymous viewer apply.
 */
export async function loadOwnOfflineCard(): Promise<OfflineCardLoad> {
  if (!(await isFeatureEnabled(PWA_FLAGS.offlineCard))) {
    return { ok: false, message: "Saving a passport card is switched off right now." };
  }
  const supabase = await createServerSupabase();
  const anon = createAnonSupabase();
  if (!supabase || !anon) return { ok: false, message: "Your card cannot be saved right now. Try again later." };

  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) return { ok: false, message: "Sign in again to save your card." };

  const [row, gateCheck] = await Promise.all([
    anon.from("public_profiles").select("*").eq("id", userId).maybeSingle(),
    isFeatureEnabled(SURFACE_FLAGS.gateCheck),
  ]);
  if (row.error) return { ok: false, message: "Your passport could not be read just now. Try again in a moment." };
  if (!row.data) {
    return {
      ok: false,
      message: "Your passport is not public right now, so a guard could not check it. Saving needs a public passport.",
    };
  }

  const profile = applyProfilePrivacy(mapPublicProfile(row.data), publicViewer());
  const card = offlineCardPayload(profile, { gateCheck, photoUrl: publicMediaUrl(profile.avatarPath) });
  if (!card) return { ok: false, message: "Add your name to your passport first, then save the card." };
  return { ok: true, card };
}
