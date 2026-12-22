"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy, IdCard, Linkedin, Mail, MessageCircle, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { companyShareLinks } from "@/lib/domain/company-ui-profile";
import { BadgePanel } from "@/features/share/badge-panel";
import { PosterDownloads } from "@/features/share/poster-downloads";
import { posterCanDraw } from "@/lib/poster/poster-text";
import { cn } from "@/lib/utils";

const shareTile =
  "flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-border bg-white px-2 py-2.5 text-xs font-medium text-foreground transition-colors hover:border-border-strong hover:bg-surface-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4.5";

/**
 * Feature "company-share-panel": one place to share an organisation. Copy the canonical
 * link, use the device share sheet, or send via WhatsApp, LinkedIn or email; plus a link
 * to the public business passport with its scannable QR code.
 */
export function CompanySharePanel({
  slug,
  name,
  className,
  openRoles = 0,
  staff = false,
  passportKind = null,
}: {
  slug: string;
  name: string;
  className?: string;
  /** Open jobs and gigs: the "Now hiring" poster is offered only when there is at least one and the poster can draw the name. */
  openRoles?: number;
  /** The viewer works for this organisation: the panel also offers the website badge. */
  staff?: boolean;
  /** Picks the badge's link target: /companies, /service-brands or /product-brands. */
  passportKind?: "service_brand" | "product_brand" | "other" | null;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");
  const [canNativeShare, setCanNativeShare] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2200);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const path = `/companies/${encodeURIComponent(slug)}`;
  const url = `${origin}${path}`;
  const links = companyShareLinks(url, name);

  async function copy() {
    const ok = await navigator.clipboard
      ?.writeText(url)
      .then(() => true)
      .catch(() => false);
    if (ok) {
      setCopied(true);
      toast.success("Link copied");
    } else {
      inputRef.current?.select();
      toast.error("Copy is blocked here. The link is selected; copy it manually.");
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={cn("h-11 gap-1.5 px-3.5 sm:h-8", className)}
        onClick={() => {
          setOrigin(window.location.origin);
          setCanNativeShare(typeof navigator.share === "function");
          setOpen(true);
        }}
        aria-haspopup="dialog"
      >
        <Share2 aria-hidden />
        Share
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Share {name}</DialogTitle>
          <DialogDescription>
            Anyone with the link sees the public organisation page. Private documents and member details stay private.
          </DialogDescription>

          <div className="mt-4 flex items-center gap-2">
            <label htmlFor={`share-link-${slug}`} className="sr-only">
              Organisation link
            </label>
            <Input
              id={`share-link-${slug}`}
              ref={inputRef}
              readOnly
              value={url}
              onFocus={(event) => event.currentTarget.select()}
              className="h-11 min-w-0 flex-1 font-mono text-xs sm:h-9"
            />
            <Button type="button" onClick={copy} className="h-11 shrink-0 sm:h-9" disabled={!origin}>
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
            </Button>
          </div>

          <ul className="mt-3 grid grid-cols-3 gap-2" aria-label="Share options">
            <li>
              <a href={links.whatsapp} target="_blank" rel="noopener noreferrer" className={shareTile}>
                <MessageCircle aria-hidden />
                WhatsApp
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </li>
            <li>
              <a href={links.linkedin} target="_blank" rel="noopener noreferrer" className={shareTile}>
                <Linkedin aria-hidden />
                LinkedIn
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </li>
            <li>
              <a href={links.email} className={shareTile}>
                <Mail aria-hidden />
                Email
              </a>
            </li>
          </ul>

          {canNativeShare ? (
            <Button
              type="button"
              variant="secondary"
              className="mt-2 h-11 w-full sm:h-9"
              onClick={() => {
                void navigator.share({ title: name, text: `${name} on IDENTITI`, url }).catch(() => undefined);
              }}
            >
              <Share2 aria-hidden />
              More apps…
            </Button>
          ) : null}

          <Link
            href={`/org/${encodeURIComponent(slug)}/passport`}
            className="mt-3 flex min-h-11 items-center gap-3 rounded-xl border border-border bg-surface-muted/60 px-3 py-2.5 text-sm transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => setOpen(false)}
          >
            <IdCard className="size-5 shrink-0 text-brand" aria-hidden />
            <span className="min-w-0">
              <span className="block font-medium text-foreground">Business passport with QR code</span>
              <span className="block text-xs leading-5 text-muted-foreground">
                A one-page public summary to print or show on site. Download the QR as PNG.
              </span>
            </span>
          </Link>

          {openRoles > 0 && posterCanDraw(name) ? (
            <PosterDownloads kind="company" posterKey={slug} heading="“Now hiring” poster for WhatsApp Status" className="mt-3" />
          ) : null}

          {staff ? <BadgePanel target={{ kind: "company", slug, name, passportKind }} className="mt-3" /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
