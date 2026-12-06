"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Wordmark } from "@/components/layout/app-shell";
import { useDictionary } from "@/components/providers/locale-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { safeNextPath } from "@/lib/auth/next-path";
import { formatMessage } from "@/lib/i18n";
import {
  RESEND_COOLDOWN_SECONDS,
  extractOtp,
  formatIndianMobile,
  normalisePhoneInput,
  sendOtpErrorKey,
  toIndianMobile,
  verifyOtpErrorKey,
  type SignInErrorKey,
} from "@/features/auth/sign-in-logic";

type Pending = "send" | "resend" | "verify" | null;

async function postJson(url: string, body: Record<string, string>) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => null)) as { error?: string; dev_otp?: string } | null;
  return { response, payload };
}

export function SignInForm() {
  const router = useRouter();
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
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [focusRequest, setFocusRequest] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);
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
    setNotice(null);
    if (!digits) {
      setErrorKey("invalidPhone");
      return;
    }
    setPending(kind);
    try {
      const { response, payload } = await postJson("/api/auth/whatsapp/send-otp", { phone: digits });
      if (!response.ok) {
        setErrorKey(sendOtpErrorKey(response.status));
        return;
      }
      setDevOtp(payload?.dev_otp ?? null);
      setSecondsLeft(RESEND_COOLDOWN_SECONDS);
      if (kind === "resend") {
        setCode("");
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

  async function verifyCode() {
    if (busy) return;
    setErrorKey(null);
    setNotice(null);
    if (!digits) {
      setErrorKey("invalidPhone");
      return;
    }
    const otp = extractOtp(code);
    if (!/^\d{6}$/.test(otp)) {
      setErrorKey("invalidCode");
      return;
    }
    setPending("verify");
    let signedIn = false;
    try {
      const { response } = await postJson("/api/auth/whatsapp/verify-otp", { phone: digits, code: otp });
      if (!response.ok) {
        setErrorKey(verifyOtpErrorKey(response.status));
        return;
      }
      signedIn = true;
      router.replace(next);
      router.refresh();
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

  const helpText =
    step === "phone" ? t.phoneHelp : formatMessage(t.codeHelp, { phone: formatIndianMobile(digits ?? phone) });
  const errorText = errorKey ? t.errors[errorKey] : null;
  const describedBy = errorText ? "sign-in-help sign-in-error" : "sign-in-help";

  return (
    <main id="main-content" tabIndex={-1} className="flex min-h-dvh items-center justify-center bg-background px-4 py-16 outline-none">
      <div className="w-full max-w-md border border-border bg-white p-8">
        <Wordmark />
        <p className="mt-6 type-micro text-brand">{t.eyebrow}</p>
        <h1 className="mt-2 type-page">{t.title}</h1>
        <p id="sign-in-help" className="mt-1 text-sm text-muted-foreground">
          {helpText}
        </p>
        <form
          className="mt-4 space-y-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void (step === "phone" ? requestCode("send") : verifyCode());
          }}
        >
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="grid h-10 place-items-center rounded-lg border border-input bg-muted px-3 text-sm text-muted-foreground"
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
              className="h-10"
            />
          </div>
          {step === "code" ? (
            <>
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
                className="h-10"
              />
            </>
          ) : null}
          <Button type="submit" className="w-full" disabled={busy} aria-disabled={busy}>
            {submitLabel}
          </Button>
        </form>
        {step === "code" ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              className="text-sm font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
              disabled={busy || secondsLeft > 0}
              onClick={() => void requestCode("resend")}
            >
              {resendLabel}
            </button>
            <button
              type="button"
              className="text-sm text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground"
              disabled={busy}
              onClick={() => {
                setStep("phone");
                setCode("");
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
        <p className={notice ? "mt-3 text-sm text-muted-foreground" : "sr-only"} role="status" aria-live="polite">
          {notice}
        </p>
        {devOtp ? (
          <output className="mt-3 block text-sm text-slate-700">
            {formatMessage(t.devCode, { code: devOtp })}
          </output>
        ) : null}
        {errorText ? (
          <p id="sign-in-error" className="mt-3 text-sm text-rose-700" role="alert">
            {errorText}
          </p>
        ) : null}
        <Button variant="ghost" className="mt-4" disabled={busy} onClick={() => router.push("/")}>
          {t.back}
        </Button>
      </div>
    </main>
  );
}
