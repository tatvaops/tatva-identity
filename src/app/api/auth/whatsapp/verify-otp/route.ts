import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createWhatsAppSession } from "@/lib/auth/create-whatsapp-session";
import { normalizeIndianMobile } from "@/lib/auth/phone";
import { verifyPhoneOtp } from "@/lib/auth/phone-otp";
import { clientIp, rateLimit } from "@/lib/auth/rate-limit";
import { rejectUnsafeJsonPost } from "@/lib/auth/request-guard";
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

  try {
    const verified = await verifyPhoneOtp(digits, code);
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
