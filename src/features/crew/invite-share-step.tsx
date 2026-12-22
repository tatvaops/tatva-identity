"use client";

import { useEffect, useId, useRef, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, MessageCircle, Printer, Smartphone, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/features/messaging/use-hydrated";
import { crewInviteFootnote, crewInviteMessage, crewJoinPath, crewShareLinks, istDayMonth } from "@/lib/domain/crew-invites";

/**
 * After a join link is made: copy it, send it on WhatsApp (straight to the
 * person when a number was typed, otherwise to any chat or group), the
 * device share menu, and for a crew link a QR code that prints as a notice
 * for the site board. The link is shown only here: the database keeps just
 * its hash. A typed phone number never leaves the browser.
 */

const QR_OPTIONS = {
  type: "svg" as const,
  margin: 1,
  width: 168,
  color: { dark: "#111827", light: "#ffffff" },
  errorCorrectionLevel: "M" as const,
};

/** Copies window.location.origin + path. For the inviter who opens their own link. */
export function CopyLinkButton({
  path,
  className,
  label = "Copy invite link",
}: {
  path: string;
  className?: string;
  label?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "blocked">("idle");
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      setState("copied");
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setState("idle"), 2000);
    } catch {
      setState("blocked");
    }
  }

  return (
    <>
      <Button type="button" className={className} onClick={() => void copy()}>
        {state === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
        {state === "copied" ? "Copied" : label}
      </Button>
      <span className="sr-only" aria-live="polite">
        {state === "copied" ? "Invite link copied" : ""}
      </span>
      {state === "blocked" ? (
        <p role="alert" className="text-xs leading-5 text-muted-foreground">
          Your browser blocked copying. Copy the address from the address bar instead.
        </p>
      ) : null}
    </>
  );
}

const PRINT_CSS = `
@page { size: A4; margin: 16mm; }
* { box-sizing: border-box; }
html, body { margin: 0; background: #ffffff; color: #111827; }
body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif; }
main { max-width: 620px; margin: 0 auto; padding: 36px 28px 32px; text-align: center; border: 2px solid #111827; border-radius: 24px; }
.eyebrow { margin: 0; font-size: 13px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: #4b5563; }
h1 { margin: 14px 0 0; font-size: 38px; line-height: 1.12; overflow-wrap: anywhere; }
.role { margin: 10px 0 0; font-size: 22px; line-height: 1.3; color: #374151; overflow-wrap: anywhere; }
.qr { width: 300px; height: 300px; margin: 28px auto 0; }
.qr svg { display: block; width: 100%; height: 100%; }
ol { display: inline-block; margin: 28px auto 0; padding-left: 1.4em; text-align: left; font-size: 18px; line-height: 1.7; }
.foot { margin: 22px 0 0; font-size: 14px; line-height: 1.5; color: #4b5563; }
`;

/**
 * Opens a print window for the site notice board. Built with DOM calls and
 * textContent only: the organisation name and role are never parsed as HTML,
 * and the QR SVG is parsed as SVG, not HTML. False when pop-ups are blocked.
 */
function printNotice(input: { svg: string; organisationName: string; roleTitle: string; until: string | null }): boolean {
  const win = window.open("", "_blank", "width=760,height=960");
  if (!win) return false;
  try {
    win.opener = null;
  } catch {
    // Some browsers do not allow it; the window is ours and about:blank either way.
  }
  const doc = win.document;
  doc.title = `Join ${input.organisationName}`;
  const style = doc.createElement("style");
  style.textContent = PRINT_CSS;
  doc.head.append(style);

  const text = (tag: string, className: string, value: string) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    node.textContent = value;
    return node;
  };

  const card = doc.createElement("main");
  card.append(
    text("p", "eyebrow", "Team invite · IDENTITI"),
    text("h1", "", `Join ${input.organisationName}`),
    text("p", "role", `as ${input.roleTitle}`),
  );
  const qr = doc.createElement("div");
  qr.className = "qr";
  const parsed = new DOMParser().parseFromString(input.svg, "image/svg+xml").documentElement;
  if (parsed?.nodeName.toLowerCase() === "svg") qr.append(doc.importNode(parsed, true));
  card.append(qr);
  const steps = doc.createElement("ol");
  steps.append(
    text("li", "", "Scan this code with your phone camera."),
    text("li", "", "Sign in with your WhatsApp number."),
    text("li", "", `Tap Join ${input.organisationName}.`),
  );
  card.append(steps);
  card.append(
    text(
      "p",
      "foot",
      input.until
        ? `This code works until ${input.until}. Your role shows on your IDENTITI passport.`
        : "Your role shows on your IDENTITI passport.",
    ),
  );
  doc.body.append(card);
  win.focus();
  win.print();
  return true;
}

/** The crew link's QR code, with a print button for the site notice board. */
function NoticeBoardQr({
  url,
  organisationName,
  roleTitle,
  until,
}: {
  url: string;
  organisationName: string;
  roleTitle: string;
  until: string | null;
}) {
  const [qr, setQr] = useState<string | null>(null);
  const [printBlocked, setPrintBlocked] = useState(false);

  useEffect(() => {
    if (!url) return;
    let live = true;
    QRCode.toString(url, QR_OPTIONS)
      .then((svg) => {
        if (live) setQr(svg.replace("<svg", '<svg aria-hidden="true" focusable="false"'));
      })
      .catch(() => {
        if (live) setQr(null);
      });
    return () => {
      live = false;
    };
  }, [url]);

  function print() {
    if (!qr) return;
    setPrintBlocked(!printNotice({ svg: qr, organisationName, roleTitle, until }));
  }

  return (
    <figure className="mt-4 flex flex-col items-center gap-3 rounded-xl border border-border bg-white p-4 sm:flex-row sm:items-center sm:gap-4">
      <div role="img" aria-label={`QR code that opens the invite to join ${organisationName}`} className="size-36 shrink-0">
        {qr ? (
          <div className="size-full [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
        ) : (
          <div className="size-full animate-pulse rounded-md bg-surface-muted motion-reduce:animate-none" />
        )}
      </div>
      <figcaption className="min-w-0 text-center sm:text-left">
        <p className="text-sm font-medium text-foreground">Scan to join</p>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
          Anyone who scans it can join{until ? ` until ${until}` : ""}. Turn the link off on your Team page once your crew is in.
        </p>
        <Button type="button" variant="outline" className="mt-3 h-11 w-full sm:h-9 sm:w-auto" disabled={!qr} onClick={print}>
          <Printer aria-hidden />
          Print for the site notice board
        </Button>
        {printBlocked ? (
          <p role="alert" className="mt-1.5 text-xs leading-5 text-destructive">
            Your browser blocked the print window. Allow pop-ups for this site and try again.
          </p>
        ) : null}
      </figcaption>
    </figure>
  );
}

/** The link in a read-only field with a Copy button. */
function LinkField({ url }: { url: string }) {
  const id = useId();
  const [copied, setCopied] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setBlocked(false);
      setCopied(true);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setBlocked(true);
    }
  }

  return (
    <>
      <div className="mt-4 flex gap-2">
        <label htmlFor={id} className="sr-only">
          Invite link
        </label>
        <input
          id={id}
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
          className="h-11 min-w-0 flex-1 rounded-md border border-input bg-surface-muted px-3 text-base text-text-secondary outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10 sm:text-sm"
        />
        <Button type="button" variant="outline" onClick={() => void copy()} disabled={!url} className="h-11 shrink-0 sm:h-10">
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p className="sr-only" aria-live="polite">
        {copied ? "Invite link copied" : ""}
      </p>
      {blocked ? (
        <p role="alert" className="mt-1.5 text-xs text-muted-foreground">
          Your browser blocked copying. Select the link and copy it.
        </p>
      ) : null}
    </>
  );
}

export type InviteShareStepProps = {
  token: string;
  expiresAt: string;
  maxUses: number;
  mode: "person" | "crew";
  organisationName: string;
  roleTitle: string;
  /** Person invites: who it is for, used only in the greeting. */
  recipientName?: string | null;
  /** Person invites: their WhatsApp number. Stays in the browser; never sent to the server. */
  phone?: string | null;
  onDone?: () => void;
  onAnother?: () => void;
};

export function InviteShareStep({
  token,
  expiresAt,
  maxUses,
  mode,
  organisationName,
  roleTitle,
  recipientName,
  phone,
  onDone,
  onAnother,
}: InviteShareStepProps) {
  const hydrated = useHydrated();
  const url = hydrated ? `${window.location.origin}${crewJoinPath(token)}` : "";
  const name = recipientName?.trim() || null;
  const message = url ? crewInviteMessage({ organisationName, roleTitle, url, expiresAt, name }) : "";
  const links = message ? crewShareLinks(message, phone) : null;
  const until = istDayMonth(expiresAt);
  // Known only in the browser; false during server render and hydration.
  const canNativeShare = hydrated && typeof navigator.share === "function";

  async function nativeShare() {
    if (!message) return;
    try {
      await navigator.share({ title: `Join ${organisationName} on IDENTITI`, text: message });
    } catch {
      // Cancelled.
    }
  }

  const whatsappLabel = links?.direct ? `Send to ${name ?? "them"} on WhatsApp` : "Share on WhatsApp";

  return (
    <div>
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-success/10 text-success [&_svg]:size-5">
          <Check strokeWidth={2.5} />
        </span>
        <div className="min-w-0">
          <p className="type-card text-foreground">Invite ready</p>
          <p className="mt-0.5 text-sm leading-6 text-text-secondary">
            {mode === "person"
              ? `Send it to ${name ?? "the person"} on WhatsApp. They join as ${roleTitle}.`
              : `Share it in your crew's WhatsApp group, or print the QR code for the site. They join as ${roleTitle}.`}
          </p>
        </div>
      </div>

      <LinkField url={url} />

      <div className="mt-3 grid gap-2">
        {links ? (
          <Button asChild variant="success" size="lg" className="h-auto min-h-12 w-full whitespace-normal py-3 leading-5 sm:h-auto sm:min-h-11">
            <a href={links.direct ?? links.group} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden />
              {whatsappLabel}
              <span className="sr-only"> (opens WhatsApp)</span>
            </a>
          </Button>
        ) : (
          <div className="h-12 rounded-full bg-surface-muted sm:h-11" aria-hidden />
        )}
        {links?.direct ? (
          <Button asChild variant="outline" className="h-11 w-full sm:h-10">
            <a href={links.group} target="_blank" rel="noopener noreferrer">
              <Users aria-hidden />
              Choose another chat
              <span className="sr-only"> (opens WhatsApp)</span>
            </a>
          </Button>
        ) : null}
        {canNativeShare && message ? (
          <Button type="button" variant="outline" className="h-11 w-full sm:h-10" onClick={() => void nativeShare()}>
            <Smartphone aria-hidden />
            More apps
          </Button>
        ) : null}
      </div>
      {phone && links && !links.direct ? (
        <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
          We couldn&apos;t read that number as a mobile, so WhatsApp lets you choose the chat.
        </p>
      ) : null}

      {mode === "crew" && url ? (
        <NoticeBoardQr url={url} organisationName={organisationName} roleTitle={roleTitle} until={until} />
      ) : null}

      <p className="mt-4 rounded-lg border border-border bg-surface-muted/60 px-3 py-2.5 text-xs leading-5 text-text-secondary">
        {crewInviteFootnote({ maxUses, expiresAt })}
      </p>

      {onDone || onAnother ? (
        <div className="mt-4 grid gap-2 sm:flex sm:justify-end">
          {onAnother ? (
            <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onAnother}>
              Make another link
            </Button>
          ) : null}
          {onDone ? (
            <Button type="button" className="h-11 sm:h-9" onClick={onDone}>
              Done
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
