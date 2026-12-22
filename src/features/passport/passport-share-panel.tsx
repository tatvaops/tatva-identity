"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Check, Link2, Linkedin, Mail, MessageCircle, Printer, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { PWA_FLAGS } from "@/features/pwa/constants";
import { OfflineCardSave } from "@/features/pwa/offline-card-save";
import { passportShareIntents } from "@/lib/domain/passport-ui-helpers";
import { cn } from "@/lib/utils";

/** Feature key: passport-share-panel */
export const PASSPORT_SHARE_PANEL_KEY = "passport-share-panel";

/** The owner's passport workspace. The public passport lives under /passport/<handle>. */
const OWNER_WORKSPACE_PATH = "/passport";

const noopSubscribe = () => () => undefined;

function useCanNativeShare() {
  return useSyncExternalStore(
    noopSubscribe,
    () => typeof navigator !== "undefined" && typeof navigator.share === "function",
    () => false,
  );
}

/** "Save card for this phone": only on the owner's own workspace, never on a public passport (/passport/<handle>). */
function useOfferCardSave() {
  const on = useFeature(PWA_FLAGS.offlineCard);
  const pathname = usePathname();
  return on && pathname === OWNER_WORKSPACE_PATH;
}

const ACTION =
  "h-11 gap-1.5 px-3 text-[13px] sm:h-9 [&_svg]:size-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1";

/**
 * Share actions for a passport: copy link, native share sheet (when the device
 * has one), WhatsApp, LinkedIn and email intents, and print / save as PDF.
 * `path` is the public passport path; `url` overrides it with an absolute URL
 * when the server already knows the origin.
 */
export function PassportSharePanel({
  path,
  url,
  name,
  showPrint = true,
  className,
  label = "Share passport",
}: Readonly<{
  path: string;
  url?: string;
  name: string;
  showPrint?: boolean;
  className?: string;
  label?: string;
}>) {
  const [copied, setCopied] = useState(false);
  const canShare = useCanNativeShare();
  const enabled = useFeature(PASSPORT_SHARE_PANEL_KEY);
  const saveCard = useOfferCardSave();

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const absolute = () => url ?? `${window.location.origin}${path}`;

  async function copy() {
    const link = absolute();
    const ok = await navigator.clipboard
      ?.writeText(link)
      .then(() => true)
      .catch(() => false);
    if (ok) {
      setCopied(true);
      toast.success("Passport link copied", { description: link });
    } else {
      toast.error("Could not copy the link", { description: link });
    }
  }

  function openIntent(kind: "whatsapp" | "linkedin" | "email") {
    const intents = passportShareIntents(absolute(), name);
    if (kind === "email") {
      window.location.href = intents.email;
      return;
    }
    window.open(intents[kind], "_blank", "noopener,noreferrer");
  }

  async function nativeShare() {
    await navigator
      .share({ title: `${name} · Professional passport`, url: absolute() })
      .catch(() => undefined);
  }

  if (!enabled && !saveCard) return null;

  const actions = enabled ? (
    <div role="group" aria-label={label} className={cn("flex flex-wrap items-center gap-2 print:hidden", saveCard ? null : className)}>
      <Button type="button" variant="outline" size="sm" className={ACTION} onClick={copy}>
        {copied ? <Check aria-hidden className="text-verify" /> : <Link2 aria-hidden />}
        <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
      </Button>
      {canShare ? (
        <Button type="button" variant="outline" size="sm" className={ACTION} onClick={nativeShare}>
          <Share2 aria-hidden />
          Share
        </Button>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={ACTION}
        onClick={() => openIntent("whatsapp")}
        aria-label="Share on WhatsApp (opens in a new tab)"
      >
        <MessageCircle aria-hidden />
        WhatsApp
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={ACTION}
        onClick={() => openIntent("linkedin")}
        aria-label="Share on LinkedIn (opens in a new tab)"
      >
        <Linkedin aria-hidden />
        LinkedIn
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={ACTION}
        onClick={() => openIntent("email")}
        aria-label="Share by email"
      >
        <Mail aria-hidden />
        Email
      </Button>
      {showPrint ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={ACTION}
          onClick={() => window.print()}
          aria-label="Print or save as PDF"
        >
          <Printer aria-hidden />
          <span>
            Print<span className="hidden sm:inline"> / PDF</span>
          </span>
        </Button>
      ) : null}
    </div>
  ) : null;

  if (!saveCard) return actions;
  // The owner's workspace also keeps the card on this phone for a site gate with no signal.
  return (
    <div className={cn("print:hidden", className)}>
      {actions}
      <OfflineCardSave className={actions ? "mt-3" : undefined} />
    </div>
  );
}
