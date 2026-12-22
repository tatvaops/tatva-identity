import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { mayRevealDevOtp } from "@/lib/auth/local-otp";
import { enforceOtpSendLimits } from "@/lib/auth/otp-limits";
import { normalizeIndianMobile } from "@/lib/auth/phone";
import { sendPhoneOtp } from "@/lib/auth/phone-otp";
import { clientIp } from "@/lib/auth/rate-limit";
import { rejectUnsafeJsonPost } from "@/lib/auth/request-guard";
import { errorFields, logEvent } from "@/lib/observability/log";

const bodySchema = z.object({
  phone: z.string().min(10).max(20),
});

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

  try {
    const result = await sendPhoneOtp(digits, ip);
    if (!result.ok) {
      logEvent("error", "otp.send_failed", { status: result.status });
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    const host = request.headers.get("host") ?? request.nextUrl.host;
    const devOtp = result.devOtp && mayRevealDevOtp(host) ? result.devOtp : undefined;
    return NextResponse.json({
      ok: true,
      provider: result.provider,
      ...(devOtp ? { dev_otp: devOtp } : {}),
    });
  } catch (error) {
    logEvent("error", "otp.send_failed", errorFields(error));
    return NextResponse.json({ error: "Could not send the WhatsApp code. Try again in a moment." }, { status: 502 });
  }
}
