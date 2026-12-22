import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createWhatsAppSession } from "@/lib/auth/create-whatsapp-session";
import {
  OTP_ACCEPTED_COOKIE,
  acceptedCodeMatches,
  acceptedCookieOptions,
  consumeContinuationToken,
  issueContinuationToken,
  recallAcceptedLogin,
  rememberAcceptedLogin,
  signAcceptedCode,
} from "@/lib/auth/otp-continuation";
import { enforceOtpVerifyLimits } from "@/lib/auth/otp-limits";
import { normalizeIndianMobile } from "@/lib/auth/phone";
import { verifyPhoneOtp } from "@/lib/auth/phone-otp";
import { clientIp } from "@/lib/auth/rate-limit";
import { rejectUnsafeJsonPost } from "@/lib/auth/request-guard";
import type { VerifiedPhone } from "@/lib/auth/whatsapp-identity";
import { errorFields, logEvent } from "@/lib/observability/log";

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
  const session = await createWhatsAppSession(request, verified);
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

  try {
    if (continuationToken) {
      const profile = await consumeContinuationToken(continuationToken, digits);
      if (!profile) {
        return NextResponse.json(
          { error: "This WhatsApp code was already used or expired. Tap Resend and enter the latest 6 digits." },
          { status: 401 },
        );
      }
      return finishSession(request, { ok: true, provider: "tatva-otp", digits, profile });
    }

    const cached = code ? await recallAcceptedLogin(digits, code) : null;
    const acceptedCookie = request.cookies.get(OTP_ACCEPTED_COOKIE)?.value;
    if (cached && code && (acceptedCodeMatches(acceptedCookie, digits, code) || cached.userId)) {
      return finishSession(request, { ok: true, provider: "tatva-otp", digits, profile: cached }, code);
    }

    const verified = await verifyPhoneOtp(digits, code!, ip);
    if (!verified.ok) {
      logEvent("info", "otp.verify_rejected", { status: verified.status });
      return NextResponse.json(
        { error: verified.error, ...(verified.code ? { code: verified.code } : {}) },
        { status: verified.status },
      );
    }
    if (verified.provider !== "local" && code) {
      try {
        await rememberAcceptedLogin(digits, code, verified.profile);
      } catch (error) {
        logEvent("warn", "otp.accepted_cache_failed", errorFields(error));
      }
    }
    return finishSession(request, verified, code);
  } catch (error) {
    logEvent("error", "otp.verify_failed", errorFields(error));
    return NextResponse.json({ error: "Could not verify the code. Try again in a moment." }, { status: 500 });
  }
}
