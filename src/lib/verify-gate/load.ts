import { mapCert, mapExperience, mapPublicProfile } from "@/lib/data/mappers";
import { createAnonSupabase } from "@/lib/supabase/anon";
import { loadGateSubjectWith, type GateLoad, type GateReads } from "@/lib/verify-gate/gate-subject";

export type { GateLoad, GateSubject } from "@/lib/verify-gate/gate-subject";

/**
 * Loader for /verify/[handle].
 *
 * Every read goes through the cookie-less anon client, never the viewer's
 * session, so the card is exactly what an anonymous visitor may see, whoever
 * is holding the phone. This matters: with a session, the public_profiles view
 * returns an admin-hidden row to its own owner (`id = auth.uid()`), and
 * organisation reads return unlisted pages to their members. Row Level
 * Security for the anon role hides blocked, admin-hidden and switched-off
 * demonstration records; those come back as "missing" (404, no data).
 * Read-only: no view counters, no events.
 */
export async function loadGateSubject(rawHandle: string, now: Date = new Date()): Promise<GateLoad> {
  const supabase = createAnonSupabase();
  if (!supabase) return { status: "unavailable" };

  const reads: GateReads = {
    async profileByHandle(handle) {
      const { data, error } = await supabase.from("public_profiles").select("*").eq("handle", handle).maybeSingle();
      if (error) return { ok: false };
      return { ok: true, data: data ? mapPublicProfile(data) : null };
    },
    async renamedHandle(handle) {
      const resolved = await supabase.rpc("identity_resolve_handle", { p_handle: handle });
      const id = typeof resolved.data === "string" ? resolved.data : null;
      if (resolved.error || !id) return null;
      const { data } = await supabase.from("public_profiles").select("handle").eq("id", id).maybeSingle();
      return typeof data?.handle === "string" ? data.handle : null;
    },
    async publicCredentials(profileId) {
      const { data, error } = await supabase
        .from("profile_certifications")
        .select("*")
        .eq("profile_id", profileId)
        .eq("public_visible", true);
      if (error) return { ok: false };
      return { ok: true, data: (data ?? []).map(mapCert) };
    },
    async experiences(profileId) {
      const { data, error } = await supabase
        .from("professional_experiences")
        .select("*")
        .eq("profile_id", profileId)
        .order("start_date", { ascending: false });
      if (error) return { ok: false };
      return { ok: true, data: (data ?? []).map(mapExperience) };
    },
    async organisationName(organisationId) {
      const { data, error } = await supabase.from("organisations").select("id, name").eq("id", organisationId).maybeSingle();
      if (error || !data || typeof data.name !== "string" || !data.name.trim()) return null;
      return { id: String(data.id), name: data.name };
    },
  };

  return loadGateSubjectWith(reads, rawHandle, now);
}
