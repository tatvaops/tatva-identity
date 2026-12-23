"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useDictionary } from "@/components/providers/locale-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { safeNextPath } from "@/lib/auth/next-path";
import type { SignInChannel, SignInPauseReason } from "@/lib/auth/whatsapp-switch";
import { OtpBoxes, type OtpBoxesHandle } from "@/features/auth/otp-boxes";
import { MASTHEAD_EYEBROW, MASTHEAD_TITLE } from "@/features/identiti/directory-masthead";
import { formatMessage } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  RESEND_COOLDOWN_SECONDS,
  extractOtp,
  formatIndianMobile,
  normalisePhoneInput,
  pausedPanel,
  responsePauseReason,
  sendOtpErrorKey,
  signInReason,
  toIndianMobile,
  verifyOtpErrorKey,
  type SignInErrorKey,
} from "@/features/auth/sign-in-logic";

type Pending = "send" | "resend" | "verify" | null;

/** Fields sit in the white sign-in card: shared field chrome, 44px tall, 16px text (no iOS zoom). */
const FIELD = "h-11 px-3 text-base";
const TEXT_ACTION =
  "min-h-11 rounded-sm text-[13px] font-medium text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline";
const EYEBROW = MASTHEAD_EYEBROW;
const TITLE = cn(MASTHEAD_TITLE, "mt-1.5");

async function postJson(url: string, body: Record<string, string | undefined>) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => null)) as {
    error?: string;
    code?: string;
    dev_otp?: string;
    sessionReady?: boolean;
    retryable?: boolean;
    continuationToken?: string;
  } | null;
  return { response, payload };
}

/**
 * Copy for the site's own sign-in codes, used while WhatsApp sign-in is switched off
 * (only reachable on a local development server, where the code is shown on screen).
 */
const LOCAL_CODE_COPY = {
  eyebrow: "Sign-in code",
  phoneHelp: "Enter your mobile number. This development server shows the 6-digit code on screen. First use creates your profile.",
  codeHelp: "Enter the 6-digit code shown below for {phone}.",
  codeLabel: "Sign-in code",
  sendCode: "Get sign-in code",
  codeResent: "A new code is shown below.",
} as const;

/** The error lines that name WhatsApp, reworded for on-screen codes (same development-only case). */
const LOCAL_CODE_ERRORS = {
  invalidCode: "Enter the 6-digit code shown on screen.",
  wrongOrExpired: "That code is wrong or expired. Request a new one.",
  providerUnavailable: "Sign-in codes are not available right now. Try again in a few minutes.",
  linkExpired: "That sign-in link is invalid or expired. Request a sign-in code instead.",
} as const;

/** Development only: the number is not in the server's IDENTITI_LOCAL_OTP_PHONES list. */
const LOCAL_PHONE_NOT_LISTED =
  "This development server only gives on-screen codes to the numbers in IDENTITI_LOCAL_OTP_PHONES. Add this number to that list in .env.local, then try again.";

/**
 * `otpBoxes` is the settings-signin-otp-boxes switch, `channel` the code delivery and
 * `pauseReason` why that channel is off (lib/auth/whatsapp-switch.ts), all resolved by
 * the server page because sign-in sits outside the flags provider.
 */
export function SignInForm({
  otpBoxes = true,
  channel = "whatsapp",
  pauseReason = null,
}: Readonly<{ otpBoxes?: boolean; channel?: SignInChannel; pauseReason?: SignInPauseReason | null }>) {
  const search = useSearchParams();
  const copy = useDictionary();
  const t =
    channel === "local"
      ? { ...copy.signIn, ...LOCAL_CODE_COPY, errors: { ...copy.signIn.errors, ...LOCAL_CODE_ERRORS, localPhoneNotListed: LOCAL_PHONE_NOT_LISTED } }
      : { ...copy.signIn, errors: { ...copy.signIn.errors, localPhoneNotListed: LOCAL_PHONE_NOT_LISTED } };
  const next = safeNextPath(search.get("next"));
  const reason = signInReason(next);
  // Says why sign-in is needed when the person was sent here from a private page.
  const reasonLine = reason ? (
    <p className="mt-2 text-[15px] leading-6 font-medium text-foreground">{copy.signIn.reasons[reason]}</p>
  ) : null;
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [pending, setPending] = useState<Pending>(null);
  const [errorKey, setErrorKey] = useState<SignInErrorKey | null>(
    search.get("error") === "link" ? "linkExpired" : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  /** The server's own words, for a rate limit or a failure on its side. */
  const [serverError, setServerError] = useState<string | null>(null);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  /** Sign-in was paused after this page loaded, and why: show that paused panel instead of "try again". */
  const [pausedNow, setPausedNow] = useState<SignInPauseReason | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [focusRequest, setFocusRequest] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const pausedPanelRef = useRef<HTMLDivElement>(null);
  const previousStep = useRef(step);
  const boxesRef = useRef<OtpBoxesHandle>(null);
  /** The last code sent for checking, so a complete code is submitted on its own only once. */
  const submittedOtp = useRef<string | null>(null);
  const busy = pending !== null;

  useEffect(() => {
    if (step !== "code") return;
    codeRef.current?.focus();
    boxesRef.current?.focus(0);
  }, [step, focusRequest]);

  // "Use a different number" unmounts the focused button: hand focus to the number field,
  // which is enabled again only once the phone step has rendered.
  useEffect(() => {
    if (previousStep.current === "code" && step === "phone") phoneRef.current?.focus();
    previousStep.current = step;
  }, [step]);

  // Sign-in was paused mid-session and the form was replaced: move focus to the paused
  // notice so it is read out. A page that loads already paused keeps its focus.
  useEffect(() => {
    if (pausedNow) pausedPanelRef.current?.focus();
  }, [pausedNow]);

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
        // Paused after this page loaded (switched off, or this site cannot start sessions): the panel replaces the form.
        const paused = responsePauseReason(response.status, payload?.code);
        if (paused) {
          setPausedNow(paused);
          return;
        }
        const key = sendOtpErrorKey(response.status, payload?.code);
        if (response.status === 429 && payload?.error) setServerError(payload.error);
        else setErrorKey(key);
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

  /**
   * Checks the code, or with `continuationToken` finishes a sign-in whose code TatvaOps
   * already accepted but whose session did not start (no new code needed).
   */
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
    if (!continuationToken) submittedOtp.current = otp;
    setPending("verify");
    let signedIn = false;
    try {
      const body = continuationToken ? { phone: digits, continuationToken } : { phone: digits, code: otp };
      const { response, payload } = await postJson("/api/auth/whatsapp/verify-otp", body);
      if (response.ok && payload?.sessionReady === false) {
        if (payload.retryable && payload.continuationToken && attempt < 2) {
          await verifyCode(payload.continuationToken, attempt + 1);
          signedIn = true;
          return;
        }
        // Never move on as if signed in while the server says the session did not start.
        setErrorKey("verifyFailed");
        return;
      }
      if (!response.ok) {
        const paused = responsePauseReason(response.status, payload?.code);
        if (paused) {
          setPausedNow(paused);
          return;
        }
        const key = verifyOtpErrorKey(response.status, payload?.code);
        if (payload?.error && (response.status === 429 || response.status >= 500)) {
          setServerError(payload.error);
        } else {
          setErrorKey(key);
        }
        if (otpBoxes && key === "wrongOrExpired") {
          // Start the boxes over so the next attempt is a clean six digits.
          setCode("");
          setFocusRequest((value) => value + 1);
        }
        return;
      }
      signedIn = true;
      // A full page load, so every page reads the new session cookies; replace keeps this form out of Back.
      window.location.replace(next);
    } catch {
      setErrorKey("network");
    } finally {
      // Keep the button disabled while navigating away after a successful sign-in.
      if (!signedIn) setPending(null);
    }
  }

  useEffect(() => {
    if (step !== "code" || busy) return;
    const otp = extractOtp(code);
    if (!/^\d{6}$/.test(otp) || submittedOtp.current === otp) return;
    submittedOtp.current = otp;
    void verifyCode();
    // Auto-submit once for each complete 6-digit code, typed, pasted or filled in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, step, busy]);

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
  const errorText = serverError ?? (errorKey ? t.errors[errorKey] : null);
  const describedBy = errorText ? "sign-in-help sign-in-error" : "sign-in-help";

  // The panel replaces the form while sign-in is paused: a route's answer since the page loaded, else the server page's reason.
  const panel = pausedPanel({ pausedNow, channel, pauseReason, copy: copy.signIn });
  if (panel) {
    return (
      <div className="w-full">
        <p className={EYEBROW}>{copy.signIn.eyebrow}</p>
        <h1 className={TITLE}>{t.title}</h1>
        {reasonLine}
        <div
          ref={pausedPanelRef}
          tabIndex={-1}
          role="status"
          className="mt-4 rounded-lg border border-border bg-background p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-white"
        >
          <p className="type-card text-foreground">{panel.title}</p>
          <p className="mt-1.5 text-sm leading-6 text-text-secondary">{panel.body}</p>
        </div>
        <Button asChild className="mt-4 h-11 w-full text-sm font-semibold focus-visible:ring-offset-white sm:h-11">
          <Link href="/professionals">{copy.signIn.paused.browse}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="w-full">
      <p className={EYEBROW}>{channel === "local" ? LOCAL_CODE_COPY.eyebrow : "WhatsApp OTP"}</p>
      <h1 className={TITLE}>{t.title}</h1>
      {reasonLine}
      <p id="sign-in-help" className={cn(reasonLine ? "mt-1" : "mt-2", "text-[15px] leading-6 text-text-secondary")}>
        {helpText}
      </p>
      <form
        className="mt-5 space-y-3"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void (step === "phone" ? requestCode("send") : verifyCode());
        }}
      >
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="grid h-11 shrink-0 place-items-center rounded-md border border-input bg-background px-3 text-base font-medium tabular-nums text-text-secondary"
          >
            {t.countryCode}
          </span>
          <label htmlFor="phone" className="sr-only">
            {t.phoneLabel}
          </label>
          <Input
            ref={phoneRef}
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
            {otpBoxes ? (
              <OtpBoxes
                ref={boxesRef}
                value={code}
                onChange={(value) => {
                  setCode(value);
                  if (errorKey === "invalidCode" || errorKey === "wrongOrExpired") setErrorKey(null);
                }}
                label={t.codeLabel}
                describedBy={describedBy}
                invalid={errorKey === "invalidCode" || errorKey === "wrongOrExpired"}
                disabled={busy}
              />
            ) : (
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
                  className={cn(FIELD, "tracking-[0.28em] placeholder:tracking-normal")}
                />
              </>
            )}
          </div>
        ) : null}
        <Button
          type="submit"
          size="lg"
          className="h-11 w-full text-sm font-semibold focus-visible:ring-offset-white sm:h-11"
          disabled={busy}
          aria-disabled={busy}
        >
          {submitLabel}
        </Button>
      </form>
      {step === "code" ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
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
              setServerError(null);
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
      <p className={notice ? "mt-2 text-sm leading-6 text-text-secondary" : "sr-only"} role="status" aria-live="polite">
        {notice}
      </p>
      {devOtp ? (
        <output className="mt-2 block rounded-md border border-dashed border-border-strong bg-background px-3 py-2 font-mono text-sm tabular-nums text-foreground">
          {formatMessage(t.devCode, { code: devOtp })}
        </output>
      ) : null}
      {errorText ? (
        <p id="sign-in-error" className="mt-2 text-sm leading-6 font-medium text-destructive" role="alert">
          {errorText}
        </p>
      ) : null}
    </div>
  );
}

/** Same footprint as the form, so the card does not jump when it hydrates. */
export function SignInFormSkeleton({ label }: Readonly<{ label: string }>) {
  const bar = "rounded bg-[color-mix(in_srgb,var(--foreground)_8%,white)]";
  return (
    <div className="w-full">
      <span className="sr-only" role="status">
        {label}
      </span>
      <div aria-hidden>
        <div className={cn(bar, "h-3 w-24")} />
        <div className={cn(bar, "mt-2.5 h-9 w-32 rounded-md")} />
        <div className={cn(bar, "mt-3 h-4 w-full")} />
        <div className={cn(bar, "mt-2 h-4 w-2/3")} />
        <div className="mt-5 flex gap-2">
          <div className={cn(bar, "h-11 w-14 rounded-md")} />
          <div className={cn(bar, "h-11 flex-1 rounded-md")} />
        </div>
        <div className={cn(bar, "mt-3 h-11 rounded-full")} />
      </div>
    </div>
  );
}
