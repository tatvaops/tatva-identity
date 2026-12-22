"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Linkedin, Mail, MessageCircle, Share2, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { PosterDownloads } from "@/features/share/poster-downloads";
import { careerJobPath } from "@/lib/domain/career-routes";
import { cn } from "@/lib/utils";

type OpeningKind = "job" | "gig";

/** Public page of the opening: jobs live under /careers, gigs under /gigs. */
function openingPath(kind: OpeningKind, id: string) {
  return kind === "gig" ? `/gigs/${encodeURIComponent(id)}` : careerJobPath(id);
}

const SHARE_ROW =
  "flex min-h-11 w-full items-center gap-3 rounded-md border border-border bg-white px-3 text-sm font-medium text-foreground outline-none transition-colors hover:border-border-strong hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground";

// Matches TITLE_TEMPLATE in src/lib/seo/site.ts ("%s · IDENTITI").
const TITLE_SUFFIX = " · IDENTITI";

function shareTitle(given?: string) {
  if (given?.trim()) return given.trim();
  // Job pages title themselves "<role> · IDENTITI"; drop only that brand suffix.
  const raw = document.title.trim();
  const title = raw.endsWith(TITLE_SUFFIX) ? raw.slice(0, -TITLE_SUFFIX.length).trim() : raw;
  return title || "Open role on IDENTITI";
}

/** The original one-tap behaviour, kept for when the share sheet is switched off. */
function QuickShareButton({ jobId, kind, className }: Readonly<{ jobId: string; kind: OpeningKind; className?: string }>) {
  const idle = `Share ${kind}`;
  const [label, setLabel] = useState(idle);

  async function share() {
    const url = `${window.location.origin}${openingPath(kind, jobId)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: kind === "gig" ? "Open gig" : "Open role", url });
      } else {
        await navigator.clipboard.writeText(url);
        setLabel("Link copied");
        window.setTimeout(() => setLabel(idle), 1800);
      }
    } catch {
      // Sharing was cancelled; keep the page unchanged.
    }
  }

  return (
    <Button type="button" variant="outline" className={className} onClick={() => void share()}>
      <Share2 aria-hidden />
      <span aria-live="polite">{label}</span>
    </Button>
  );
}

/**
 * posting-share-sheet: copy link, WhatsApp, LinkedIn, email, the device share
 * menu and a QR code for notice boards and site offices.
 */
function ShareSheet({
  jobId,
  jobTitle,
  kind,
  posterable,
  className,
}: Readonly<{ jobId: string; jobTitle?: string; kind: OpeningKind; posterable: boolean; className?: string }>) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("Open role on IDENTITI");
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const copiedTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  function openSheet() {
    const link = `${window.location.origin}${openingPath(kind, jobId)}`;
    setUrl(link);
    setTitle(shareTitle(jobTitle));
    setCanNativeShare(typeof navigator.share === "function");
    setCopied(false);
    setOpen(true);
    if (!qr) {
      QRCode.toString(link, {
        type: "svg",
        margin: 1,
        width: 168,
        color: { dark: "#111827", light: "#ffffff" },
        errorCorrectionLevel: "M",
      })
        .then((svg) => setQr(svg.replace("<svg", '<svg aria-hidden="true" focusable="false"')))
        .catch(() => setQr(null));
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the link stays selectable in the field.
    }
  }

  async function nativeShare() {
    try {
      await navigator.share({ title, url });
    } catch {
      // Cancelled.
    }
  }

  const links = [
    {
      key: "whatsapp",
      label: "WhatsApp",
      icon: <MessageCircle aria-hidden />,
      newTab: true,
      href: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`,
    },
    {
      key: "linkedin",
      label: "LinkedIn",
      icon: <Linkedin aria-hidden />,
      newTab: true,
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
    },
    {
      key: "email",
      label: "Email",
      icon: <Mail aria-hidden />,
      // mailto: hands off to the mail app; a new tab would be left blank.
      newTab: false,
      href: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${title}\n\n${url}`)}`,
    },
  ];

  return (
    <>
      <Button type="button" variant="outline" className={className} onClick={openSheet} aria-haspopup="dialog">
        <Share2 aria-hidden />
        Share {kind}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[min(480px,calc(100%-1.5rem))]">
          <DialogTitle>Share this {kind}</DialogTitle>
          <DialogDescription className="mt-1 break-words">{title}</DialogDescription>

          <div className="mt-4 flex gap-2">
            <label htmlFor={`share-url-${jobId}`} className="sr-only">
              {kind === "gig" ? "Gig link" : "Job link"}
            </label>
            <input
              id={`share-url-${jobId}`}
              readOnly
              value={url}
              onFocus={(event) => event.currentTarget.select()}
              className="h-11 min-w-0 flex-1 rounded-md border border-input bg-surface-muted px-3 text-base text-text-secondary outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10 sm:text-sm"
            />
            <Button type="button" onClick={() => void copy()} className="h-11 shrink-0 sm:h-10">
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <p className="sr-only" aria-live="polite">
            {copied ? "Link copied to clipboard" : ""}
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
            <ul className="grid gap-2">
              {links.map((link) => (
                <li key={link.key}>
                  <a
                    href={link.href}
                    {...(link.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className={SHARE_ROW}
                  >
                    {link.icon}
                    {link.label}
                    {link.newTab ? <span className="sr-only"> (opens in a new tab)</span> : null}
                  </a>
                </li>
              ))}
              {canNativeShare ? (
                <li>
                  <button type="button" onClick={() => void nativeShare()} className={SHARE_ROW}>
                    <Smartphone aria-hidden />
                    More apps on this device
                  </button>
                </li>
              ) : null}
            </ul>
            <figure className="flex flex-col items-center rounded-lg border border-border bg-white p-3">
              <div role="img" aria-label={`QR code that opens this ${kind}`} className="size-36">
                {qr ? (
                  <div className="size-full [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
                ) : (
                  <div className={cn("size-full rounded-md bg-surface-muted")} />
                )}
              </div>
              <figcaption className="mt-2 max-w-36 text-center text-xs leading-5 text-muted-foreground">
                Scan to open. Print it for a site notice board.
              </figcaption>
            </figure>
          </div>

          {posterable ? <PosterDownloads kind={kind} posterKey={jobId} className="mt-4 border-t border-border pt-4" /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ShareJobButton({
  jobId,
  title,
  kind = "job",
  posterable = false,
  className,
}: Readonly<{
  jobId: string;
  title?: string;
  kind?: OpeningKind;
  /** Open, with a title the poster font can draw: offer the WhatsApp Status poster. */
  posterable?: boolean;
  className?: string;
}>) {
  const enhanced = useFeature("posting-share-sheet");
  return enhanced ? (
    <ShareSheet jobId={jobId} jobTitle={title} kind={kind} posterable={posterable} className={className} />
  ) : (
    <QuickShareButton jobId={jobId} kind={kind} className={className} />
  );
}
