import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { sessionUserMeta, type VerifiedPhone } from "@/lib/auth/whatsapp-identity";
import { errorFields, logEvent } from "@/lib/observability/log";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  appMetadataMarker,
  assessExistingAuthUser,
  authConflict,
  randomUnusablePassword,
} from "@/lib/auth/session-adoption";
import { attachTatvaOpsSessionCookies } from "@/lib/tatva-ops/session-cookies";
import { tatvaIdentityIssuer } from "@/lib/tatva-ops/stack";
import { supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";
import type { EmailOtpType } from "@supabase/supabase-js";

/**
 * Issues a Supabase session for a phone number that Tatva Vision (or the local
 * OTP mode) has just verified.
 *
 * Supabase Auth settings this relies on (dashboard, not visible in the repo):
 * - Email sign-in / sign-ups through the public API disabled ("Allow new users
 *   to sign up" off; the Email provider is only used through admin.generateLink).
 * - Anonymous sign-ins and phone (SMS) sign-in disabled.
 * - "Confirm email" on, so a publicly created row could never be used unconfirmed.
 * Accounts are created only here and by the operator console with the service
 * role. Even so, an existing account is adopted only when it is provably tied
 * to this phone (see lib/auth/session-adoption.ts); otherwise sign-in is refused.
 */
export async function createWhatsAppSession(request: NextRequest, verified: VerifiedPhone) {
  const admin = createAdminSupabase();
  const url = supabaseUrl();
  const anon = supabaseAnonKey();
  if (!admin || !url || !anon) {
    logEvent("error", "auth.session_not_configured", { provider: verified.provider });
    return NextResponse.json({ error: "Sign-in is not configured." }, { status: 500 });
  }

  const meta = sessionUserMeta(verified);
  const expected = { email: meta.email, phone: meta.phone, identityKey: meta.identityKey };
  const userMetadata = {
    full_name: meta.fullName,
    phone: meta.phone,
    identity_key: meta.identityKey,
    auth_provider: meta.authProvider,
    avatar_url: meta.avatarUrl,
    tatva_email: meta.tatvaEmail,
  };
  // app_metadata can only be written with the service role: it marks rows this flow created.
  const appMetadata = appMetadataMarker(meta.identityKey);

  let createdId: string | null = null;
  const created = await admin.auth.admin.createUser({
    email: meta.email,
    email_confirm: true,
    phone: meta.phone,
    phone_confirm: true,
    user_metadata: userMetadata,
    app_metadata: appMetadata,
  });
  if (!created.error) {
    createdId = created.data.user?.id ?? null;
  } else if (authConflict(created.error) !== "email") {
    // The phone is held by another row, or phone accounts are unavailable:
    // create the email-keyed account alone (still marked).
    const emailOnly = await admin.auth.admin.createUser({
      email: meta.email,
      email_confirm: true,
      user_metadata: userMetadata,
      app_metadata: appMetadata,
    });
    if (!emailOnly.error) {
      createdId = emailOnly.data.user?.id ?? null;
    } else if (authConflict(emailOnly.error) !== "email") {
      logEvent("error", "auth.session_create_user_failed", {
        provider: verified.provider,
        ...errorFields(emailOnly.error),
      });
      return NextResponse.json({ error: "Could not create your profile." }, { status: 500 });
    }
  }

  const redirectTo = `${request.nextUrl.origin}/auth/callback`;
  const generated = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: meta.email,
    options: { redirectTo },
  });
  if (generated.error || !generated.data.properties.hashed_token || !generated.data.user?.id) {
    logEvent("error", "auth.session_link_failed", {
      provider: verified.provider,
      missing_token: !generated.error,
      ...errorFields(generated.error),
    });
    return NextResponse.json({ error: "Could not start a session." }, { status: 500 });
  }
  let link = generated.data;
  const linkedUser = generated.data.user;

  if (createdId) {
    if (linkedUser.id !== createdId) {
      logEvent("error", "auth.session_user_mismatch", { provider: verified.provider });
      return NextResponse.json({ error: "Could not start a session." }, { status: 500 });
    }
  } else {
    const decision = assessExistingAuthUser(linkedUser, expected);
    if (decision === "refuse") {
      logEvent("warn", "auth.session_adoption_refused", { provider: verified.provider, user_id: linkedUser.id });
      return NextResponse.json(
        { error: "This number is linked to an account that needs a manual check. Contact support to sign in." },
        { status: 409 },
      );
    }
    if (decision === "repair") {
      // Legacy row tied to the phone only by user-editable metadata: cut off any
      // password set on it and mark it before it is used.
      const repaired = await admin.auth.admin.updateUserById(linkedUser.id, {
        password: randomUnusablePassword(),
        app_metadata: appMetadataMarker(meta.identityKey, linkedUser.app_metadata),
      });
      if (repaired.error) {
        logEvent("error", "auth.session_repair_failed", { provider: verified.provider, ...errorFields(repaired.error) });
        return NextResponse.json({ error: "Could not start a session." }, { status: 500 });
      }
      logEvent("info", "auth.session_legacy_account_repaired", { provider: verified.provider, user_id: linkedUser.id });
      // Issue the session from a link generated after the repair.
      const fresh = await admin.auth.admin.generateLink({ type: "magiclink", email: meta.email, options: { redirectTo } });
      if (fresh.error || !fresh.data.properties.hashed_token || fresh.data.user?.id !== linkedUser.id) {
        logEvent("error", "auth.session_link_failed", { provider: verified.provider, ...errorFields(fresh.error) });
        return NextResponse.json({ error: "Could not start a session." }, { status: 500 });
      }
      link = fresh.data;
    } else if (decision === "adopt_and_mark") {
      const marked = await admin.auth.admin.updateUserById(linkedUser.id, {
        app_metadata: appMetadataMarker(meta.identityKey, linkedUser.app_metadata),
      });
      if (marked.error) logEvent("warn", "auth.session_mark_failed", errorFields(marked.error));
    }
  }

  // A real display name replaces the placeholder once, and refreshes the auth metadata.
  const profilePatch: Record<string, unknown> = {};
  if (meta.fullName && meta.fullName !== "New professional") {
    profilePatch.full_name = meta.fullName;
  }
  if (Object.keys(profilePatch).length > 0) {
    const patched = await admin
      .from("profiles")
      .update(profilePatch)
      .eq("id", linkedUser.id)
      .eq("full_name", "New professional");
    if (patched.error) {
      logEvent("warn", "auth.session_profile_name_failed", errorFields(patched.error));
    }
  }
  if (meta.fullName !== "New professional") {
    const updated = await admin.auth.admin.updateUserById(linkedUser.id, { user_metadata: userMetadata });
    if (updated.error) {
      logEvent("warn", "auth.session_metadata_failed", errorFields(updated.error));
    }
  }

  const body = NextResponse.json({ ok: true, provider: verified.provider });
  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          body.cookies.set(name, value, options);
        });
      },
    },
  });

  const type = (link.properties.verification_type || "magiclink") as EmailOtpType;
  const first = await supabase.auth.verifyOtp({ type, token_hash: link.properties.hashed_token });
  if (first.error) {
    const second = await supabase.auth.verifyOtp({ type: "email", token_hash: link.properties.hashed_token });
    if (second.error) {
      logEvent("error", "auth.session_verify_failed", {
        provider: verified.provider,
        ...errorFields(second.error),
      });
      return NextResponse.json({ error: "Could not start a session." }, { status: 500 });
    }
  }

  // Bind TatvaOps OTP tokens to this deployment's stack issuer so project /
  // address reads never send a devopsapi token to opsapi (or the reverse).
  if (verified.provider === "tatva-vision" && verified.profile.token) {
    attachTatvaOpsSessionCookies(body, {
      accessToken: verified.profile.token,
      refreshToken: verified.profile.refreshToken,
      userId: verified.profile.userId,
      issuer: tatvaIdentityIssuer(),
    });
  }

  return body;
}
