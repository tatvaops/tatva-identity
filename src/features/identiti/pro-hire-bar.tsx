"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InitialsAvatar } from "@/components/identity/visuals";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { PRO_HERO_SENTINEL_ID } from "@/lib/domain/pro-ui-hero";
import { cn } from "@/lib/utils";

/**
 * posting-pro-hire-bar: on phones, once the hero's actions scroll out of view,
 * a slim bar keeps the person's name, availability and Message one tap away.
 * Sits above the app's bottom navigation; hidden from md up, where the hero
 * and sidebar stay in reach.
 */
export function ProHireBar({
  profileId,
  name,
  avatarPath,
  status,
  open,
  messageHref,
  signedIn,
}: Readonly<{
  profileId: string;
  name: string;
  avatarPath: string | null;
  /** Availability label when the viewer may see it, otherwise trade or role. */
  status: string | null;
  /** True when the status is an open-to-work availability. */
  open: boolean;
  messageHref: string;
  signedIn: boolean;
}>) {
  const enabled = useFeature("posting-pro-hire-bar");
  const reduce = useReducedMotion();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const target = document.getElementById(PRO_HERO_SENTINEL_ID);
    if (!target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setVisible(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [enabled]);

  if (!enabled) return null;

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          key="pro-hire-bar"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
          transition={{ duration: reduce ? 0.12 : 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-x-0 bottom-[var(--shell-bottom-bar,calc(4rem+env(safe-area-inset-bottom)))] z-30 px-3 pb-[calc(0.5rem+var(--shell-bottom-safe,0px))] md:hidden"
        >
          <div
            role="region"
            aria-label={`Contact ${name}`}
            className="mx-auto flex max-w-lg items-center gap-3 rounded-2xl border border-border bg-white/95 py-2 pl-2.5 pr-2 shadow-[0_10px_36px_-8px_rgba(15,23,42,0.22)] backdrop-blur-md"
          >
            <InitialsAvatar initials={initialsFromName(name)} hue={hueFromId(profileId)} size={36} src={avatarPath} className="ring-0" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{name}</p>
              {status ? (
                <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                  <span
                    aria-hidden
                    className={cn("size-1.5 shrink-0 rounded-full", open ? "bg-verify" : "bg-border-strong")}
                  />
                  <span className="truncate">{status}</span>
                </p>
              ) : null}
            </div>
            <Button asChild className="h-11 shrink-0 px-4">
              <Link href={messageHref}>
                <MessageCircle aria-hidden />
                {signedIn ? (
                  "Message"
                ) : (
                  <>
                    Sign in<span className="sr-only"> to message</span>
                  </>
                )}
              </Link>
            </Button>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
