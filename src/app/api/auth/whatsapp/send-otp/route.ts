import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { mayRevealDevOtp } from "@/lib/auth/local-otp";
import { enforceOtpSendLimits } from "@/lib/auth/otp-limits";
import { normalizeIndianMobile } from "@/lib/auth/phone";
import { sendPhoneOtp } from "@/lib/auth/phone-otp";
import { clientIp } from "@/lib/auth/rate-limit";
import { rejectUnsafeJsonPost } from "@/lib/auth/request-guard";
import { localCodePhoneAllowed, signInChannel } from "@/lib/auth/whatsapp-switch";
import { LOCAL_PHONE_NOT_LISTED_CODE, SIGN_IN_NOT_CONFIGURED_CODE, SIGN_IN_PAUSED_CODE } from "@/features/auth/sign-in-logic";
import { errorFields, logEvent } from "@/lib/observability/log";
import { sessionsConfigured } from "@/lib/supabase/env";

const bodySchema = z.object({
  phone: z.string().min(10).max(20),
});

export async function POST(request: NextRequest) {
  const rejected = rejectUnsafeJsonPost(request.headers);
  if (rejected) {
    logEvent("warn", "otp.send_blocked", { reason: rejected.status === 403 ? "cross_site" : "content_type" });
    return NextResponse.json({ error: rejected.error }, { status: rejected.status });
  }

  // Right after the guard, before the body, the rate limits, the switch or TatvaOps: a deployment that cannot
  // start sessions sends no code and keeps nothing, so it costs nothing to answer, and a visitor who tries
  // during the pause has not used up their codes for when it lifts.
  if (!sessionsConfigured()) {
    logEvent("warn", "otp.send_paused", { reason: "sessions_not_configured" });
    return NextResponse.json({ error: "Sign-in isn't set up on this site yet.", code: SIGN_IN_NOT_CONFIGURED_CODE }, { status: 503 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter a 10-digit Indian mobile number." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  const digits = parsed.success ? normalizeIndianMobile(parsed.data.phone) : null;
  if (!digits) {
    return NextResponse.json({ error: "Enter a 10-digit Indian mobile number." }, { status: 400 });
  }

  const ip = clientIp(request.headers);
  const limited = await enforceOtpSendLimits(digits, ip);
  if (!limited.ok) {
    logEvent("warn", "otp.send_rate_limited", { retry_after: limited.retryAfterSeconds });
    return NextResponse.json(
      {
        error: "Too many codes requested. Wait a few minutes.",
        code: "OTP_RATE_LIMITED",
        retryAfterSeconds: limited.retryAfterSeconds,
      },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } },
    );
  }

  const host = request.headers.get("host") ?? request.nextUrl.host;
  const channel = await signInChannel(host, request.headers);
  if (channel === "off") {
    logEvent("info", "otp.send_paused", { reason: "whatsapp_switched_off" });
    return NextResponse.json({ error: "Mobile sign-in is paused on this site.", code: SIGN_IN_PAUSED_CODE }, { status: 503 });
  }
  if (channel === "local" && !localCodePhoneAllowed(digits)) {
    logEvent("warn", "otp.send_blocked", { reason: "local_phone_not_listed" });
    return NextResponse.json(
      { error: "This development server only gives on-screen codes to the numbers in IDENTITI_LOCAL_OTP_PHONES.", code: LOCAL_PHONE_NOT_LISTED_CODE },
      { status: 403 },
    );
  }
  const provider = channel === "whatsapp" ? "tatva-otp" : "local";
  try {
    const result = await sendPhoneOtp(digits, { provider, clientIp: ip });
    if (!result.ok) {
      logEvent("error", "otp.send_failed", { provider, status: result.status });
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    const devOtp = result.devOtp && mayRevealDevOtp(host) ? result.devOtp : undefined;
    return NextResponse.json({
      ok: true,
      provider: result.provider,
      ...(devOtp ? { dev_otp: devOtp } : {}),
    });
  } catch (error) {
    logEvent("error", "otp.send_failed", { provider, ...errorFields(error) });
    return NextResponse.json({ error: "Could not send the WhatsApp code. Try again in a moment." }, { status: 502 });
  }
}
