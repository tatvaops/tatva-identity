"use client";

import Link from "next/link";
import { useEffect, useState, type ComponentProps, type MouseEvent } from "react";
import { ArrowRight, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PassportQrDownload } from "@/components/identity/passport-qr-download";
import { PassportSharePanel } from "@/features/passport/passport-share-panel";
import { editorFromHref, openSectionEditor } from "@/features/passport/editor-events";
import { cn } from "@/lib/utils";

/**
 * A link to a passport edit window (`?edit=<kind>`). When this page already renders that window it
 * opens straight away, with no page load; otherwise the link is followed and the window opens on
 * the page that renders it. Plain links (no `edit`) behave like any other link.
 */
export function EditorLink({
  href,
  onClick,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const kind = editorFromHref(href);
  return (
    <Link
      href={href}
      {...props}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (!kind || event.defaultPrevented) return;
        // A new tab, a new window or a download keeps the browser's own behaviour.
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (openSectionEditor(kind)) event.preventDefault();
      }}
    />
  );
}

/**
 * Share sheet for the member's own passport: the QR code (drawn in the browser when the sheet first
 * opens), its PNG download and the share actions. A generated signup handle is never printed: until
 * the member chooses a public link the sheet asks them to, and leaves out the copy and share
 * actions, whose confirmations print the address.
 */
export function PassportShareSheet({
  path,
  name,
  handleLabel,
  className,
}: Readonly<{
  /** /passport/<handle>: the public passport. */
  path: string;
  name: string;
  /** "@handle" once chosen; null while the account still has its generated handle. */
  handleLabel: string | null;
  className?: string;
}>) {
  const [open, setOpen] = useState(false);
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open || svg) return;
    let live = true;
    import("qrcode")
      .then(({ default: QRCode }) =>
        QRCode.toString(`${window.location.origin}${path}`, {
          type: "svg",
          margin: 1,
          width: 176,
          color: { dark: "#111827", light: "#ffffff" },
          errorCorrectionLevel: "M",
        }),
      )
      .then((markup) => {
        if (live) setSvg(markup.replace("<svg", '<svg aria-hidden="true" focusable="false"'));
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [open, svg, path]);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="touch"
        className={cn("gap-1.5", className)}
        aria-haspopup="dialog"
        onClick={() => {
          setFailed(false);
          setOpen(true);
        }}
      >
        <QrCode aria-hidden />
        Share
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:w-[min(440px,calc(100%-1.5rem))]">
          <DialogHeader>
            <DialogTitle>Share your passport</DialogTitle>
            <DialogDescription>
              Anyone with the link or the code sees your public passport. Your private documents never show on it.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex flex-col items-center">
            <div
              className="grid size-44 place-items-center overflow-hidden rounded-xl border border-border bg-white p-2 [&_svg]:h-full [&_svg]:w-full"
              role="img"
              aria-label={`QR code for ${name}'s public passport`}
            >
              {svg ? (
                // Markup drawn by the qrcode library from this page's own address.
                <div aria-hidden className="size-full" dangerouslySetInnerHTML={{ __html: svg }} />
              ) : failed ? (
                <p className="px-3 text-center text-xs leading-5 text-muted-foreground">
                  The code could not be drawn. The link still works.
                </p>
              ) : (
                <span aria-hidden className="skeleton-shimmer size-full rounded-md" />
              )}
            </div>
            {svg ? (
              <PassportQrDownload
                svg={svg}
                fileName="passport-qr.png"
                label="Download the code"
                withIcon
                className="mt-3 w-full max-w-60"
              />
            ) : null}
          </div>
          {handleLabel ? (
            <div className="mt-4 border-t border-border pt-4">
              <p className="type-micro">Your public link</p>
              <p className="mt-1 truncate text-[15px] font-semibold text-foreground">{handleLabel}</p>
              <PassportSharePanel path={path} name={name} showPrint={false} className="mt-3" />
            </div>
          ) : (
            <div className="mt-4 rounded-lg border border-border bg-surface-muted/60 p-3.5">
              <p className="text-sm font-semibold text-foreground">Choose your public link first</p>
              <p className="mt-1 text-sm leading-6 text-text-secondary">
                Your passport still has the address it was given at signup. Choose a short name people can remember, then
                copy or share the link from here.
              </p>
              <Button asChild size="touch" className="mt-3 gap-1.5">
                <Link href="/settings#profile">
                  Choose your link
                  <ArrowRight aria-hidden />
                </Link>
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
