"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Check, Link2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { colleagueInviteText, whatsappShareHref } from "@/features/network/network-hub-model";
import { product } from "@/lib/config";
import { cn } from "@/lib/utils";

/**
 * Feature: messaging-network-hub
 * "Invite a colleague": the member's public passport link, sent on WhatsApp or
 * copied. Only rendered once the member has chosen a public handle, so a
 * machine link (u-…) is never shared. The origin is read at tap time, so the
 * link always points at the site the member is using.
 */
export function InviteColleague({ path, className }: Readonly<{ path: string; className?: string }>) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const link = () => `${window.location.origin}${path}`;

  function sendOnWhatsApp() {
    window.open(whatsappShareHref(colleagueInviteText(link(), product.name)), "_blank", "noopener,noreferrer");
  }

  async function copy() {
    const url = link();
    const ok = await navigator.clipboard
      ?.writeText(url)
      .then(() => true)
      .catch(() => false);
    if (ok) {
      setCopied(true);
      toast.success("Passport link copied", { description: url });
    } else {
      toast.error("Could not copy the link", { description: url });
    }
  }

  return (
    <section
      aria-labelledby="network-invite-title"
      className={cn("rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-card)]", className)}
    >
      <h2 id="network-invite-title" className="type-card text-foreground">
        Invite a colleague
      </h2>
      <p className="mt-1 text-sm leading-6 text-text-secondary">
        Send your passport link so they can see your work and join you here.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button type="button" size="touch" className="min-w-0 px-3" onClick={sendOnWhatsApp}>
          <MessageCircle aria-hidden />
          <span className="truncate">WhatsApp</span>
          <ArrowUpRight className="opacity-80" aria-hidden />
          <span className="sr-only">(opens WhatsApp)</span>
        </Button>
        <Button type="button" size="touch" variant="outline" className="min-w-0 bg-white px-3" onClick={copy}>
          {copied ? <Check className="text-verify" aria-hidden /> : <Link2 aria-hidden />}
          <span className="truncate" aria-live="polite">
            {copied ? "Copied" : "Copy link"}
          </span>
        </Button>
      </div>
    </section>
  );
}
