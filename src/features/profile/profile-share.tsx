"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Check, Copy, IdCard, Printer, QrCode, Share2 } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { PassportQrDownload } from "@/components/identity/passport-qr-download";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { ProfilePrintButton } from "@/features/profile/profile-print-portal";
import { ProfileVCardButton, type ProfileVCardContact } from "@/features/profile/profile-vcard";
import { BadgePanel } from "@/features/share/badge-panel";
import { PosterDownloads } from "@/features/share/poster-downloads";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { cn } from "@/lib/utils";

type ShareProps = {
  handle: string;
  occupationMode?: string;
  className?: string;
  /** Optional: shown in the sheet title and share text. */
  name?: string;
  /** Optional: when given, the sheet also offers "Save contact" (feature profile-vcard-download). */
  contact?: ProfileVCardContact;
  organisationName?: string | null;
  /** The viewer owns this profile: the sheet also offers the website badge. */
  owner?: boolean;
  /**
   * Offer "Print or PDF" from this control instead of a separate button in the action row
   * (feature profile-print-one-pager). The page must render ProfilePrintSheet.
   */
  includePrint?: boolean;
  /**
   * Trigger text. Defaults to "Share". May be a short phone label beside a longer one
   * ("Share" below sm, "Share passport" from sm), each shown with a responsive class.
   */
  label?: ReactNode;
  /**
   * The person's limited passport page (for example "/passport/ananya"), offered inside the
   * share sheet as its own link. Only shown in the sheet (feature profile-share-qr).
   */
  passportLink?: Readonly<{ href: string; label: string }> | null;
};

/**
 * Share control for a public person profile. Props are backward compatible with the
 * original one-tap button. With feature `profile-share-qr` on (default) it opens a share
 * sheet: QR quick-view, QR PNG download, copy link, device share and optional vCard.
 */
export function ProfileShareButton(props: ShareProps) {
  const sheet = useFeature("profile-share-qr");
  if (sheet) return <ProfileShareSheet {...props} />;
  // Without the sheet there is nowhere to tuck Print, so it stays a sibling button.
  return (
    <>
      <QuickShareButton {...props} />
      {/* Full width below sm so it is not left as an orphaned half-width button in the action grid. */}
      {props.includePrint ? <ProfilePrintButton className="col-span-2 sm:col-span-1" /> : null}
    </>
  );
}

/** The original behaviour: device share sheet, else copy to clipboard. */
function QuickShareButton({ handle, occupationMode, className, name, label = "Share" }: ShareProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  return (
    <Button
      variant="outline"
      size="sm"
      className={cn("gap-1.5", className)}
      onClick={async () => {
        const url = `${window.location.origin}${personPublicHref(handle, occupationMode)}`;
        if (navigator.share) {
          await navigator.share({ url, title: name ? `${name} on IDENTITI` : "Professional profile" }).catch(() => undefined);
          return;
        }
        const ok = await navigator.clipboard
          .writeText(url)
          .then(() => true)
          .catch(() => false);
        if (ok) setCopied(true);
      }}
    >
      {copied ? <Check aria-hidden /> : <Share2 aria-hidden />}
      <span aria-live="polite">{copied ? "Link copied" : label}</span>
    </Button>
  );
}

function ProfileShareSheet({
  handle,
  occupationMode,
  className,
  name,
  contact,
  organisationName,
  owner = false,
  includePrint = false,
  label = "Share",
  passportLink = null,
}: ShareProps) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [svg, setSvg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const reduceMotion = useReducedMotion();
  const printEnabled = useFeature("profile-print-one-pager");
  const fieldId = useId();
  const path = personPublicHref(handle, occupationMode);
  const displayName = name ?? contact?.fullName;

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) return;
    const link = `${window.location.origin}${path}`;
    setUrl(link);
    setCanShare(typeof navigator.share === "function");
    if (svg) return;
    import("qrcode")
      .then(({ default: QRCode }) =>
        QRCode.toString(link, {
          type: "svg",
          margin: 1,
          width: 220,
          color: { dark: "#111827", light: "#ffffff" },
          errorCorrectionLevel: "M",
        }),
      )
      .then((markup) => setSvg(markup.replace("<svg", '<svg aria-hidden="true" focusable="false"')))
      .catch(() => setSvg(null));
  }

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copyLink() {
    const ok = navigator.clipboard
      ? await navigator.clipboard
          .writeText(url)
          .then(() => true)
          .catch(() => false)
      : false;
    if (ok) {
      setCopied(true);
      toast.success("Profile link copied");
      return;
    }
    inputRef.current?.select();
    toast("Link selected", { description: "Press Ctrl+C (or Cmd+C) to copy it." });
  }

  async function nativeShare() {
    await navigator
      .share({ url, title: displayName ? `${displayName} on IDENTITI` : "Professional profile" })
      .catch(() => undefined);
  }

  function printOnePager() {
    // Close first so focus returns to the page, then let the dialog unmount before printing.
    setOpen(false);
    window.setTimeout(() => window.print(), 200);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className={cn("gap-1.5", className)}>
          <Share2 aria-hidden />
          <span>{label}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:w-[min(600px,calc(100%-2rem))] sm:p-5">
        <DialogTitle>{displayName ? `Share ${displayName}` : "Share profile"}</DialogTitle>
        <DialogDescription className="mt-1">
          The link opens the public profile. Anything hidden by privacy settings stays hidden.
        </DialogDescription>

        <div className="mt-4 grid gap-4 sm:grid-cols-[196px_minmax(0,1fr)] sm:gap-5">
          <figure className="mx-auto w-full max-w-[208px] sm:mx-0">
            <div
              role="img"
              aria-label={`QR code that opens ${displayName ? `${displayName}'s` : "this"} profile`}
              className="relative aspect-square overflow-hidden rounded-xl border border-border bg-white p-2 shadow-[var(--shadow-xs)] [&_svg]:h-full [&_svg]:w-full"
            >
              {svg ? (
                <motion.div
                  initial={reduceMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="size-full"
                  dangerouslySetInnerHTML={{ __html: svg }}
                />
              ) : (
                <div className="grid size-full place-items-center rounded-lg bg-surface-muted motion-safe:animate-pulse">
                  <QrCode className="size-7 text-muted-foreground" aria-hidden />
                </div>
              )}
            </div>
            <figcaption className="type-meta mt-2 text-center">Scan with a phone camera to open it.</figcaption>
          </figure>

          <div className="min-w-0 space-y-3">
            <div>
              <label htmlFor={fieldId} className="type-micro">
                Profile link
              </label>
              <div className="mt-1.5 flex min-w-0 items-center gap-2">
                <input
                  id={fieldId}
                  ref={inputRef}
                  readOnly
                  value={url}
                  onFocus={(event) => event.currentTarget.select()}
                  className="h-11 min-w-0 flex-1 truncate rounded-lg border border-border bg-surface-muted px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10"
                />
                <Button type="button" onClick={copyLink} className="h-11 shrink-0 gap-1.5 sm:h-10" disabled={!url}>
                  {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                  <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
                </Button>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {canShare ? (
                <Button type="button" variant="outline" className="h-11 gap-1.5 sm:h-10" onClick={nativeShare}>
                  <Share2 aria-hidden />
                  Share via device
                </Button>
              ) : null}
              {svg ? (
                <PassportQrDownload
                  svg={svg}
                  fileName={`${handle}-profile-qr.png`}
                  label="Download QR"
                  withIcon
                  className="mt-0 h-11 gap-1.5 text-sm sm:h-10"
                />
              ) : null}
              {contact ? (
                <ProfileVCardButton contact={contact} organisationName={organisationName} size="default" className="h-11 sm:h-10" />
              ) : null}
              {includePrint && printEnabled ? (
                <Button type="button" variant="outline" className="h-11 gap-1.5 sm:h-10" onClick={printOnePager}>
                  <Printer aria-hidden />
                  Print or PDF
                  <span className="sr-only"> a one-page summary of this profile</span>
                </Button>
              ) : null}
              {passportLink ? (
                <Button asChild variant="outline" className="h-11 gap-1.5 sm:h-10">
                  <Link href={passportLink.href} onClick={() => setOpen(false)}>
                    <IdCard aria-hidden />
                    {passportLink.label}
                  </Link>
                </Button>
              ) : null}
            </div>

            <PosterDownloads kind="person" posterKey={handle} heading="Passport poster for WhatsApp Status" />

            {owner ? <BadgePanel target={{ kind: "person", handle, name: displayName ?? handle, occupationMode }} /> : null}

            <p className="border-t border-border pt-3 text-xs leading-5 text-muted-foreground">
              Print the QR on a site board or ID card. It points at the live profile, so it never goes out of date.
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
