"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useDictionary } from "@/components/providers/locale-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { safeNextPath } from "@/lib/auth/next-path";
import { formatMessage } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  RESEND_COOLDOWN_SECONDS,
  extractOtp,
  normalisePhoneInput,
  sendOtpErrorKey,
  toIndianMobile,
  verifyOtpErrorKey,
  type SignInErrorKey,
} from "@/features/auth/sign-in-logic";

type Pending = "send" | "resend" | "verify" | null;

/** Fields sit on the ink stage: solid white, 16px text (no iOS zoom), white focus ring off the ink. */
const FIELD =
  "h-10 rounded-md border-transparent px-3 text-base focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-ink disabled:bg-white/85 disabled:text-foreground/70 sm:h-9";
const TEXT_ACTION =
  "min-h-10 rounded-sm text-[13px] font-medium text-white/85 underline-offset-4 hover:text-white hover:underline focus-visible:ring-white focus-visible:ring-offset-ink disabled:cursor-not-allowed disabled:text-white/45 disabled:no-underline sm:min-h-9";

async function postJson(url: string, body: Record<string, string | undefined>) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => null)) as {
    error?: string;
    dev_otp?: string;
    sessionReady?: boolean;
    retryable?: boolean;
    continuationToken?: string;
  } | null;
  return { response, payload };
}

export function SignInForm() {
  const search = useSearchParams();
  const copy = useDictionary();
  const t = copy.signIn;
  const next = safeNextPath(search.get("next"));
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [pending, setPending] = useState<Pending>(null);
  const [errorKey, setErrorKey] = useState<SignInErrorKey | null>(
    search.get("error") === "link" ? "linkExpired" : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [focusRequest, setFocusRequest] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);
  const submittedOtp = useRef<string | null>(null);
  const busy = pending !== null;

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step, focusRequest]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setTimeout(() => setSecondsLeft((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  const digits = toIndianMobile(phone);

  async function requestCode(kind: "send" | "resend") {
    if (busy) return;
    setErrorKey(null);
    setServerError(null);
    setNotice(null);
    if (!digits) {
      setErrorKey("invalidPhone");
      return;
    }
    setPending(kind);
    try {
      const { response, payload } = await postJson("/api/auth/whatsapp/send-otp", { phone: digits });
      if (!response.ok) {
        if (response.status === 429 && payload?.error) setServerError(payload.error);
        else setErrorKey(sendOtpErrorKey(response.status));
        return;
      }
      setDevOtp(payload?.dev_otp ?? null);
      setSecondsLeft(RESEND_COOLDOWN_SECONDS);
      if (kind === "resend") {
        setCode("");
        submittedOtp.current = null;
        setNotice(t.codeResent);
        setFocusRequest((value) => value + 1);
      }
      setStep("code");
    } catch {
      setErrorKey("network");
    } finally {
      setPending(null);
    }
  }

  async function verifyCode(continuationToken?: string, attempt = 0) {
    if (busy && !continuationToken) return;
    setErrorKey(null);
    setServerError(null);
    setNotice(null);
    if (!digits) {
      setErrorKey("invalidPhone");
      return;
    }
    const otp = extractOtp(code);
    if (!continuationToken && !/^\d{6}$/.test(otp)) {
      setErrorKey("invalidCode");
      return;
    }
    setPending("verify");
    let signedIn = false;
    try {
      const body = continuationToken
        ? { phone: digits, continuationToken }
        : { phone: digits, code: otp };
      const { response, payload } = await postJson("/api/auth/whatsapp/verify-otp", body);
      if (response.ok && payload?.sessionReady === false && payload.retryable && payload.continuationToken && attempt < 2) {
        await verifyCode(payload.continuationToken, attempt + 1);
        signedIn = true;
        return;
      }
      if (!response.ok) {
        if (payload?.error && (response.status === 429 || response.status >= 500)) setServerError(payload.error);
        else setErrorKey(verifyOtpErrorKey(response.status));
        return;
      }
      signedIn = true;
      window.location.assign(next);
    } catch {
      setErrorKey("network");
    } finally {
      // Keep the button disabled while navigating away after a successful sign-in.
      if (!signedIn) setPending(null);
    }
  }

  let submitLabel = t.verify;
  if (step === "phone") submitLabel = pending === "send" ? t.sendingCode : t.sendCode;
  else if (pending === "verify") submitLabel = t.verifying;

  let resendLabel = t.resend;
  if (pending === "resend") resendLabel = t.resending;
  else if (secondsLeft > 0) resendLabel = formatMessage(t.resendIn, { seconds: secondsLeft });

  let resendAnnouncement = "";
  if (step === "code") {
    resendAnnouncement =
      secondsLeft > 0
        ? formatMessage(t.resendWaitAnnouncement, { seconds: RESEND_COOLDOWN_SECONDS })
        : t.resendReadyAnnouncement;
  }

  useEffect(() => {
    if (step !== "code" || busy) return;
    const otp = extractOtp(code);
    if (!/^\d{6}$/.test(otp) || submittedOtp.current === otp) return;
    submittedOtp.current = otp;
    void verifyCode();
    // Auto-submit once for each complete 6-digit code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, step, busy]);

  const helpText = step === "phone" ? t.phoneHelp : t.codeHelp;
  const errorText = serverError ?? (errorKey ? t.errors[errorKey] : null);
  const describedBy = errorText ? "sign-in-help sign-in-error" : "sign-in-help";

  return (
    <div className="w-full max-w-[22.5rem]">
      <p className="type-micro text-white/60">WhatsApp OTP</p>
      <h1 className="mt-1.5 text-[1.35rem] font-semibold tracking-tight text-white sm:text-[1.5rem]">{t.title}</h1>
      <p id="sign-in-help" className="mt-1.5 max-w-sm text-sm leading-6 text-white/68">
        {helpText}
      </p>
      <form
        className="mt-4 space-y-2.5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void (step === "phone" ? requestCode("send") : verifyCode());
        }}
      >
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="grid h-10 shrink-0 place-items-center rounded-md border border-white/15 bg-white/[0.08] px-2.5 text-sm font-medium text-white/85 sm:h-9"
          >
            {t.countryCode}
          </span>
          <label htmlFor="phone" className="sr-only">
            {t.phoneLabel}
          </label>
          <Input
            id="phone"
            name="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            required
            value={phone}
            onChange={(event) => setPhone(normalisePhoneInput(event.target.value))}
            placeholder={t.phonePlaceholder}
            disabled={busy || step === "code"}
            aria-describedby={describedBy}
            aria-invalid={errorKey === "invalidPhone" || undefined}
            className={FIELD}
          />
        </div>
        {step === "code" ? (
          <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-300">
            <label htmlFor="otp-code" className="sr-only">
              {t.codeLabel}
            </label>
            <Input
              ref={codeRef}
              id="otp-code"
              name="otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              value={code}
              onChange={(event) => setCode(extractOtp(event.target.value))}
              placeholder={t.codePlaceholder}
              disabled={busy}
              aria-describedby={describedBy}
              aria-invalid={errorKey === "invalidCode" || errorKey === "wrongOrExpired" || undefined}
              className={cn(FIELD, "tracking-[0.28em] placeholder:tracking-normal")}
            />
          </div>
        ) : null}
        <Button
          type="submit"
          size="lg"
          className="h-10 w-full bg-brand text-sm font-semibold text-white hover:bg-brand-hover focus-visible:ring-white focus-visible:ring-offset-ink sm:h-9"
          disabled={busy}
          aria-disabled={busy}
        >
          {submitLabel}
        </Button>
      </form>
      {step === "code" ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            className={TEXT_ACTION}
            disabled={busy || secondsLeft > 0}
            onClick={() => void requestCode("resend")}
          >
            {resendLabel}
          </button>
          <button
            type="button"
            className={TEXT_ACTION}
            disabled={busy}
            onClick={() => {
              setStep("phone");
              setCode("");
              submittedOtp.current = null;
              setDevOtp(null);
              setErrorKey(null);
              setNotice(null);
              setSecondsLeft(0);
            }}
          >
            {t.useDifferentNumber}
          </button>
        </div>
      ) : null}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {resendAnnouncement}
      </p>
      <p className={notice ? "mt-2.5 text-sm text-white/75" : "sr-only"} role="status" aria-live="polite">
        {notice}
      </p>
      {devOtp ? (
        <output className="mt-2.5 block text-sm text-white/80">
          {formatMessage(t.devCode, { code: devOtp })}
        </output>
      ) : null}
      {errorText ? (
        <p id="sign-in-error" className="mt-2.5 text-sm leading-6 text-red-300" role="alert">
          {errorText}
        </p>
      ) : null}
    </div>
  );
}

/** Same footprint as the form, so the stage does not jump when it hydrates. */
export function SignInFormSkeleton({ label }: Readonly<{ label: string }>) {
  return (
    <div className="w-full max-w-[22.5rem]">
      <span className="sr-only" role="status">
        {label}
      </span>
      <div aria-hidden>
        <div className="h-7 w-28 rounded-md bg-white/10" />
        <div className="mt-2.5 h-4 w-full max-w-sm rounded bg-white/10" />
        <div className="mt-1.5 h-4 w-2/3 rounded bg-white/10" />
        <div className="mt-4 flex gap-2">
          <div className="h-10 w-12 rounded-md bg-white/[0.08] sm:h-9" />
          <div className="h-10 flex-1 rounded-md bg-white/15 sm:h-9" />
        </div>
        <div className="mt-2.5 h-10 rounded-md bg-white/25 sm:h-9" />
      </div>
    </div>
  );
}
