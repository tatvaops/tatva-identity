import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { mayRevealDevOtp } from "@/lib/auth/local-otp";
import { normalizeIndianMobile } from "@/lib/auth/phone";
import { sendPhoneOtp } from "@/lib/auth/phone-otp";
import { clientIp, rateLimit } from "@/lib/auth/rate-limit";
import { rejectUnsafeJsonPost } from "@/lib/auth/request-guard";
import { localCodePhoneAllowed, signInChannel } from "@/lib/auth/whatsapp-switch";
import { LOCAL_PHONE_NOT_LISTED_CODE, SIGN_IN_PAUSED_CODE } from "@/features/auth/sign-in-logic";
import { errorFields, logEvent } from "@/lib/observability/log";

const bodySchema = z.object({
  phone: z.string().min(10).max(16),
});

const WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: NextRequest) {
  const rejected = rejectUnsafeJsonPost(request.headers);
  if (rejected) {
    logEvent("warn", "otp.send_blocked", { reason: rejected.status === 403 ? "cross_site" : "content_type" });
    return NextResponse.json({ error: rejected.error }, { status: rejected.status });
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
  const phoneLimit = await rateLimit({ key: `otp:send:phone:${digits}`, max: 5, windowMs: WINDOW_MS });
  const ipLimit = await rateLimit({ key: `otp:send:ip:${ip}`, max: 5, windowMs: WINDOW_MS });
  if (!phoneLimit.ok || !ipLimit.ok) {
    logEvent("warn", "otp.send_rate_limited", { by_phone: !phoneLimit.ok, by_ip: !ipLimit.ok });
    return NextResponse.json(
      { error: "Too many codes requested. Wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(WINDOW_MS / 1000)) } },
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
  const provider = channel === "whatsapp" ? "tatva-vision" : "local";
  try {
    const result = await sendPhoneOtp(digits, provider);
    if (!result.ok) {
      logEvent("error", "otp.send_failed", { provider });
      return NextResponse.json({ error: result.error }, { status: 500 });
    }
    const devOtp = result.devOtp && mayRevealDevOtp(host) ? result.devOtp : undefined;
    return NextResponse.json({
      ok: true,
      provider: result.provider,
      ...(devOtp ? { dev_otp: devOtp } : {}),
    });
  } catch (error) {
    logEvent("error", "otp.send_failed", { provider, ...errorFields(error) });
    return NextResponse.json({ error: "Could not send the WhatsApp code. Try again in a moment." }, { status: 500 });
  }
}
