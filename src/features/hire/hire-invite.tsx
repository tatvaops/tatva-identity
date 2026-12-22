"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Check, Copy, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { product } from "@/lib/config";
import { hireInviteMessage, whatsappShareHref } from "@/lib/hire/invite";

/**
 * Invite someone to make a passport: one WhatsApp message, or the same text
 * copied for SMS and groups. The link is built when tapped, from the site the
 * visitor is on, and points at passport set-up (sign-in comes first there).
 * Props are plain strings, so a server component can render it.
 */
export function HireInviteButtons({ audience, city }: Readonly<{ audience: string | null; city: string | null }>) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const message = () =>
    hireInviteMessage({ audience, city, url: `${window.location.origin}/onboarding`, productName: product.name });

  function sendOnWhatsApp() {
    window.open(whatsappShareHref(message()), "_blank", "noopener,noreferrer");
  }

  async function copy() {
    const text = message();
    const ok = await navigator.clipboard
      ?.writeText(text)
      .then(() => true)
      .catch(() => false);
    if (ok) {
      setCopied(true);
      toast.success("Invite copied", { description: "Paste it into a message or a group." });
    } else {
      toast.error("Could not copy the invite", { description: text });
    }
  }

  return (
    <div className="grid grid-cols-2 gap-2">
      <Button type="button" size="touch" variant="soft" className="min-w-0 px-3" onClick={sendOnWhatsApp}>
        <MessageCircle aria-hidden />
        <span className="truncate">WhatsApp</span>
        <ArrowUpRight className="opacity-80" aria-hidden />
        <span className="sr-only">(opens WhatsApp)</span>
      </Button>
      <Button type="button" size="touch" variant="secondary" className="min-w-0 px-3" onClick={() => void copy()}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        <span className="truncate" aria-live="polite">
          {copied ? "Copied" : "Copy invite"}
        </span>
      </Button>
    </div>
  );
}
