import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptTatvaSecret, encryptTatvaSecret } from "@/lib/auth/tatva-token-crypto";
import { logEvent } from "@/lib/observability/log";

export type PmIdentityRow = {
  profile_id: string;
  pm_issuer: string;
  pm_user_id: string;
  phone_e164: string;
};

export type StoredTatvaTokens = {
  accessToken: string;
  refreshToken: string | null;
};

function missingRelation(error: { code?: string; message?: string } | null) {
  const code = error?.code ?? "";
  const message = error?.message ?? "";
  return code === "42P01" || code === "PGRST205" || /does not exist|schema cache/i.test(message);
}

export async function findPmIdentity(
  admin: SupabaseClient,
  issuer: string,
  pmUserId: string,
): Promise<PmIdentityRow | null | "unavailable"> {
  const { data, error } = await admin
    .from("tatva_pm_identities")
    .select("profile_id, pm_issuer, pm_user_id, phone_e164")
    .eq("pm_issuer", issuer)
    .eq("pm_user_id", pmUserId)
    .maybeSingle();
  if (error) {
    if (missingRelation(error)) return "unavailable";
    logEvent("warn", "auth.pm_identity_lookup_failed", { error_code: error.code ?? null });
    return "unavailable";
  }
  return (data as PmIdentityRow | null) ?? null;
}

export async function findPmIdentityByPhone(
  admin: SupabaseClient,
  phoneE164: string,
): Promise<PmIdentityRow | null | "unavailable"> {
  const { data, error } = await admin
    .from("tatva_pm_identities")
    .select("profile_id, pm_issuer, pm_user_id, phone_e164")
    .eq("phone_e164", phoneE164)
    .maybeSingle();
  if (error) {
    if (missingRelation(error)) return "unavailable";
    logEvent("warn", "auth.pm_phone_lookup_failed", { error_code: error.code ?? null });
    return "unavailable";
  }
  return (data as PmIdentityRow | null) ?? null;
}

/** The TatvaOps user bound to a profile at WhatsApp sign-in. "unavailable" when the table is missing or the read failed. */
export async function findPmIdentityForProfile(
  admin: SupabaseClient,
  profileId: string,
): Promise<PmIdentityRow | null | "unavailable"> {
  const { data, error } = await admin
    .from("tatva_pm_identities")
    .select("profile_id, pm_issuer, pm_user_id, phone_e164")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) {
    if (missingRelation(error)) return "unavailable";
    logEvent("warn", "auth.pm_profile_lookup_failed", { error_code: error.code ?? null });
    return "unavailable";
  }
  return (data as PmIdentityRow | null) ?? null;
}

export async function bindPmIdentity(
  admin: SupabaseClient,
  row: { profileId: string; issuer: string; pmUserId: string; phoneE164: string },
) {
  const { error } = await admin.from("tatva_pm_identities").upsert(
    {
      profile_id: row.profileId,
      pm_issuer: row.issuer,
      pm_user_id: row.pmUserId,
      phone_e164: row.phoneE164,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "profile_id" },
  );
  if (error && !missingRelation(error)) {
    logEvent("warn", "auth.pm_identity_bind_failed", { error_code: error.code ?? null });
  }
}

export async function storeTatvaTokens(
  admin: SupabaseClient,
  row: { issuer: string; pmUserId: string; accessToken: string; refreshToken: string | null },
) {
  const ciphertext = encryptTatvaSecret(
    JSON.stringify({ accessToken: row.accessToken, refreshToken: row.refreshToken }),
  );
  if (!ciphertext) {
    logEvent("warn", "auth.tatva_token_store_skipped", { reason: "no_encryption_key" });
    return;
  }
  const { error } = await admin.from("tatva_ops_token_store").upsert(
    {
      pm_issuer: row.issuer,
      pm_user_id: row.pmUserId,
      ciphertext,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "pm_issuer,pm_user_id" },
  );
  if (error && !missingRelation(error)) {
    logEvent("warn", "auth.tatva_token_store_failed", { error_code: error.code ?? null });
  }
}

export async function loadTatvaTokens(
  admin: SupabaseClient,
  issuer: string,
  pmUserId: string,
): Promise<StoredTatvaTokens | null> {
  const { data, error } = await admin
    .from("tatva_ops_token_store")
    .select("ciphertext")
    .eq("pm_issuer", issuer)
    .eq("pm_user_id", pmUserId)
    .maybeSingle();
  if (error || !data?.ciphertext) return null;
  const plain = decryptTatvaSecret(String(data.ciphertext));
  if (!plain) return null;
  try {
    const parsed = JSON.parse(plain) as StoredTatvaTokens;
    if (!parsed.accessToken) return null;
    return { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken ?? null };
  } catch {
    return null;
  }
}

/** Forget one TatvaOps user's stored tokens, at sign-out. A missing table is not an error. */
export async function deleteTatvaTokens(admin: SupabaseClient, issuer: string, pmUserId: string) {
  const { error } = await admin
    .from("tatva_ops_token_store")
    .delete()
    .eq("pm_issuer", issuer)
    .eq("pm_user_id", pmUserId);
  if (error && !missingRelation(error)) {
    logEvent("warn", "auth.tatva_token_delete_failed", { error_code: error.code ?? null });
  }
}
