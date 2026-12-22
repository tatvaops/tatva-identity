import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createWhatsAppSession } from "@/lib/auth/create-whatsapp-session";
import { normalizeIndianMobile } from "@/lib/auth/phone";
import { verifyPhoneOtp } from "@/lib/auth/phone-otp";
import { clientIp, rateLimit } from "@/lib/auth/rate-limit";
import { rejectUnsafeJsonPost } from "@/lib/auth/request-guard";
import { localCodePhoneAllowed, signInChannel } from "@/lib/auth/whatsapp-switch";
import { LOCAL_PHONE_NOT_LISTED_CODE, SIGN_IN_PAUSED_CODE } from "@/features/auth/sign-in-logic";
import { errorFields, logEvent } from "@/lib/observability/log";

const bodySchema = z.object({
  phone: z.string().min(10).max(16),
  code: z.string().regex(/^\d{6}$/),
});

const WINDOW_MS = 15 * 60 * 1000;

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
  const code = parsed.success ? parsed.data.code : null;
  if (!digits || !code) {
    return NextResponse.json({ error: "Enter a valid phone number and 6-digit code." }, { status: 400 });
  }

  // Per phone (independent of IP, so spreading guesses across addresses does not
  // buy more attempts) and per IP (so one address cannot probe many numbers).
  const ip = clientIp(request.headers);
  const phoneLimit = await rateLimit({ key: `otp:verify:phone:${digits}`, max: 10, windowMs: WINDOW_MS });
  const ipLimit = await rateLimit({ key: `otp:verify:ip:${ip}`, max: 30, windowMs: WINDOW_MS });
  if (!phoneLimit.ok || !ipLimit.ok) {
    logEvent("warn", "otp.verify_rate_limited", { by_phone: !phoneLimit.ok, by_ip: !ipLimit.ok });
    return NextResponse.json(
      { error: "Too many attempts. Wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(WINDOW_MS / 1000)) } },
    );
  }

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
  const provider = channel === "whatsapp" ? "tatva-vision" : "local";
  try {
    const verified = await verifyPhoneOtp(digits, code, provider);
    if (!verified.ok) {
      logEvent("info", "otp.verify_rejected", { status: verified.status });
      return NextResponse.json({ error: verified.error }, { status: verified.status });
    }
    return await createWhatsAppSession(request, verified);
  } catch (error) {
    logEvent("error", "otp.verify_failed", errorFields(error));
    return NextResponse.json({ error: "Could not verify the code. Try again in a moment." }, { status: 500 });
  }
}
