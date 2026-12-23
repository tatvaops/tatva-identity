import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { publicTatvaUser, sessionUserMeta, type VerifiedPhone } from "@/lib/auth/whatsapp-identity";
import { errorFields, logEvent } from "@/lib/observability/log";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  appMetadataMarker,
  assessExistingAuthUser,
  authConflict,
  randomUnusablePassword,
} from "@/lib/auth/session-adoption";
import {
  bindPmIdentity,
  findPmIdentity,
  findPmIdentityByPhone,
  storeTatvaTokens,
} from "@/lib/auth/pm-identity";
import { e164India } from "@/lib/auth/phone";
import { attachTatvaOpsSessionCookies, clearTatvaOpsSessionCookies } from "@/lib/tatva-ops/session-cookies";
import { tatvaIdentityIssuer } from "@/lib/tatva-ops/stack";
import { sessionsConfigured, supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";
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
  // The check that pauses sign-in up front (signInChannel), so this refusal and the paused page never disagree.
  const admin = sessionsConfigured() ? createAdminSupabase() : null;
  const url = supabaseUrl();
  const anon = supabaseAnonKey();
  if (!admin || !url || !anon) {
    logEvent("error", "auth.session_not_configured", { provider: verified.provider });
    return NextResponse.json({ error: "Sign-in is not configured." }, { status: 500 });
  }

  const meta = sessionUserMeta(verified);
  const expected = { email: meta.email, phone: meta.phone, identityKey: meta.identityKey };
  const issuer = tatvaIdentityIssuer();
  const pmUserId = verified.profile.userId?.trim() || null;
  const tatvaLogin = verified.provider !== "local";

  if (tatvaLogin && !pmUserId) {
    return NextResponse.json(
      { error: "TatvaOps did not return a user id for this number.", code: "pm_identity_required" },
      { status: 401 },
    );
  }

  let loginEmail = meta.email;
  let pmProfileId: string | null = null;
  if (tatvaLogin && pmUserId) {
    const byPm = await findPmIdentity(admin, issuer, pmUserId);
    const byPhone = await findPmIdentityByPhone(admin, e164India(verified.digits));
    if (byPm !== "unavailable" && byPhone !== "unavailable") {
      if (byPhone && byPm && byPhone.profile_id !== byPm.profile_id) {
        return NextResponse.json(
          { error: "This number is already linked to a different account." },
          { status: 409 },
        );
      }
      if (byPhone && (byPhone.pm_user_id !== pmUserId || byPhone.pm_issuer !== issuer)) {
        return NextResponse.json(
          { error: "This number is already linked to a different account." },
          { status: 409 },
        );
      }
      if (byPm) {
        const existing = await admin.auth.admin.getUserById(byPm.profile_id);
        const email = existing.data.user?.email?.trim();
        if (!email) {
          return NextResponse.json({ error: "Could not start a session." }, { status: 500 });
        }
        loginEmail = email;
        pmProfileId = byPm.profile_id;
      }
    }
  }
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
  if (!pmProfileId) {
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
    } else if (authConflict(created.error) === "phone") {
      logEvent("warn", "auth.session_phone_conflict", { provider: verified.provider });
      return NextResponse.json({ error: "This number is already linked to a different account." }, { status: 409 });
    } else if (authConflict(created.error) !== "email") {
      // Phone sign-up can be disabled even when email admin-create still works.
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
  }

  const redirectTo = `${request.nextUrl.origin}/auth/callback`;
  const generated = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: loginEmail,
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

  if (pmProfileId && linkedUser.id !== pmProfileId) {
    logEvent("warn", "auth.session_pm_mismatch", { provider: verified.provider });
    return NextResponse.json({ error: "This number is already linked to a different account." }, { status: 409 });
  }

  if (createdId) {
    if (linkedUser.id !== createdId) {
      logEvent("error", "auth.session_user_mismatch", { provider: verified.provider });
      return NextResponse.json({ error: "Could not start a session." }, { status: 500 });
    }
  } else if (!pmProfileId) {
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
      const fresh = await admin.auth.admin.generateLink({ type: "magiclink", email: loginEmail, options: { redirectTo } });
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

  if (tatvaLogin && pmUserId) {
    await bindPmIdentity(admin, {
      profileId: linkedUser.id,
      issuer,
      pmUserId,
      phoneE164: e164India(verified.digits),
    });
    if (verified.profile.token) {
      await storeTatvaTokens(admin, {
        issuer,
        pmUserId,
        accessToken: verified.profile.token,
        refreshToken: verified.profile.refreshToken,
      });
    }
  }

  const body = NextResponse.json({
    ok: true,
    sessionReady: true,
    provider: verified.provider === "local" ? "local" : "tatva-otp",
    pmUserId,
    tatvaUser: tatvaLogin ? publicTatvaUser(verified.profile) : null,
  });
  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          try {
            body.cookies.set(name, value, options);
          } catch {
            // Keep the JSON session result even if one cookie cannot be written.
          }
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

  // Any sign-in first clears the TatvaOps cookies, so it never inherits the last
  // member's tokens on a shared phone. Cookies are kept by name, so each cookie
  // set below replaces its clearing entry; one with no value here stays cleared.
  clearTatvaOpsSessionCookies(body);

  // Bind TatvaOps OTP tokens to this deployment's stack issuer so project /
  // address reads never send a devopsapi token to opsapi (or the reverse).
  if (tatvaLogin && verified.profile.token) {
    attachTatvaOpsSessionCookies(body, {
      accessToken: verified.profile.token,
      refreshToken: verified.profile.refreshToken,
      userId: verified.profile.userId,
      issuer,
    });
  }

  return body;
}
