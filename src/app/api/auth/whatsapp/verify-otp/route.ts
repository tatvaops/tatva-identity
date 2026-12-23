import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createWhatsAppSession } from "@/lib/auth/create-whatsapp-session";
import {
  OTP_ACCEPTED_COOKIE,
  acceptedCookieOptions,
  claimAcceptedLogin,
  consumeContinuationToken,
  issueContinuationToken,
  signAcceptedCode,
  startSessionOnce,
} from "@/lib/auth/otp-continuation";
import { enforceOtpVerifyLimits } from "@/lib/auth/otp-limits";
import { normalizeIndianMobile } from "@/lib/auth/phone";
import { verifyPhoneOtp } from "@/lib/auth/phone-otp";
import { clientIp } from "@/lib/auth/rate-limit";
import { rejectUnsafeJsonPost } from "@/lib/auth/request-guard";
import type { VerifiedPhone } from "@/lib/auth/whatsapp-identity";
import { localCodePhoneAllowed, signInChannel } from "@/lib/auth/whatsapp-switch";
import { LOCAL_PHONE_NOT_LISTED_CODE, SIGN_IN_NOT_CONFIGURED_CODE, SIGN_IN_PAUSED_CODE } from "@/features/auth/sign-in-logic";
import { errorFields, logEvent } from "@/lib/observability/log";
import { sessionsConfigured } from "@/lib/supabase/env";

const bodySchema = z.object({
  phone: z.string().min(10).max(20),
  code: z.string().regex(/^\d{6}$/).optional(),
  continuationToken: z.string().min(16).max(128).optional(),
});

function attachAcceptedCookie(response: NextResponse, digits: string, code: string | undefined) {
  if (!code) return response;
  const signed = signAcceptedCode(digits, code);
  if (signed) response.cookies.set(OTP_ACCEPTED_COOKIE, signed, acceptedCookieOptions());
  return response;
}

async function finishSession(request: NextRequest, verified: VerifiedPhone, code?: string) {
  const start = () => createWhatsAppSession(request, verified);
  // A TatvaOps code starts one session at most: once one has started, the login remembered for it is gone.
  const session = verified.provider === "local" ? await start() : await startSessionOnce(verified, code, start);
  if (session.status < 400) {
    // The code is dead now, so this browser's proof that it had the code accepted goes too.
    if (request.cookies.has(OTP_ACCEPTED_COOKIE)) {
      session.cookies.set(OTP_ACCEPTED_COOKIE, "", { ...acceptedCookieOptions(), maxAge: 0 });
    }
    return session;
  }
  if (session.status < 500) return attachAcceptedCookie(session, verified.digits, code);

  if (verified.provider === "local") return session;
  const continuationToken = await issueContinuationToken(verified.digits, verified.profile);
  if (!continuationToken) return session;
  logEvent("warn", "otp.session_retryable", { status: session.status });
  const retry = NextResponse.json({
    ok: true,
    sessionReady: false,
    retryable: true,
    continuationToken,
  });
  return attachAcceptedCookie(retry, verified.digits, code);
}

export async function POST(request: NextRequest) {
  const rejected = rejectUnsafeJsonPost(request.headers);
  if (rejected) {
    logEvent("warn", "otp.verify_blocked", { reason: rejected.status === 403 ? "cross_site" : "content_type" });
    return NextResponse.json({ error: rejected.error }, { status: rejected.status });
  }

  // Right after the guard, before the body, the rate limits, the switch, TatvaOps, a remembered login or a
  // continuation token: a deployment that cannot start sessions checks no code and touches no OTP state, so a
  // login remembered before the pause is still there, and nobody's attempts are used up, when it lifts.
  if (!sessionsConfigured()) {
    logEvent("warn", "otp.verify_paused", { reason: "sessions_not_configured" });
    return NextResponse.json({ error: "Sign-in isn't set up on this site yet.", code: SIGN_IN_NOT_CONFIGURED_CODE }, { status: 503 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter the 6-digit code from WhatsApp." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  const digits = parsed.success ? normalizeIndianMobile(parsed.data.phone) : null;
  const code = parsed.success ? parsed.data.code : undefined;
  const continuationToken = parsed.success ? parsed.data.continuationToken : undefined;
  if (!digits || (!code && !continuationToken)) {
    return NextResponse.json({ error: "Enter a valid phone number and 6-digit code." }, { status: 400 });
  }

  const ip = clientIp(request.headers);
  const limited = await enforceOtpVerifyLimits(digits, ip);
  if (!limited.ok) {
    logEvent("warn", "otp.verify_rate_limited", { retry_after: limited.retryAfterSeconds });
    return NextResponse.json(
      {
        error: "Too many attempts. Wait a few minutes.",
        code: "OTP_RATE_LIMITED",
        retryAfterSeconds: limited.retryAfterSeconds,
      },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } },
    );
  }

  // The sign-in switch decides before any code or continuation is looked at: while mobile
  // sign-in is paused no session starts here, not even one finished from an earlier accepted code.
  const host = request.headers.get("host") ?? request.nextUrl.host;
  const channel = await signInChannel(host, request.headers);
  if (channel === "off") {
    logEvent("info", "otp.verify_paused", { reason: "whatsapp_switched_off" });
    return NextResponse.json({ error: "Mobile sign-in is paused on this site.", code: SIGN_IN_PAUSED_CODE }, { status: 503 });
  }
  if (channel === "local" && !localCodePhoneAllowed(digits)) {
    logEvent("warn", "otp.verify_blocked", { reason: "local_phone_not_listed" });
    return NextResponse.json(
      { error: "This development server only gives on-screen codes to the numbers in IDENTITI_LOCAL_OTP_PHONES.", code: LOCAL_PHONE_NOT_LISTED_CODE },
      { status: 403 },
    );
  }
  const provider = channel === "whatsapp" ? "tatva-otp" : "local";
  try {
    if (continuationToken) {
      const profile = await consumeContinuationToken(continuationToken, digits);
      if (!profile) {
        return NextResponse.json(
          { error: "This WhatsApp code was already used or expired. Tap Resend and enter the latest 6 digits." },
          { status: 401 },
        );
      }
      return await finishSession(request, { ok: true, provider: "tatva-otp", digits, profile });
    }

    // Only the browser that had this code accepted holds its signed cookie, and only one of its
    // retries gets the remembered login. Any other request goes to TatvaOps, which refuses a used code.
    const acceptedCookie = request.cookies.get(OTP_ACCEPTED_COOKIE)?.value;
    const cached = code ? await claimAcceptedLogin(digits, code, acceptedCookie) : null;
    if (cached && code) {
      return await finishSession(request, { ok: true, provider: "tatva-otp", digits, profile: cached }, code);
    }

    const verified = await verifyPhoneOtp(digits, code!, { provider, clientIp: ip });
    if (!verified.ok) {
      logEvent("info", "otp.verify_rejected", { status: verified.status });
      return NextResponse.json(
        { error: verified.error, ...(verified.code ? { code: verified.code } : {}) },
        { status: verified.status },
      );
    }
    return await finishSession(request, verified, code);
  } catch (error) {
    logEvent("error", "otp.verify_failed", errorFields(error));
    return NextResponse.json({ error: "Could not verify the code. Try again in a moment." }, { status: 500 });
  }
}
