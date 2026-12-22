"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Fixed apply bar for phones and tablets (hidden from lg, where the apply panel
 * is a sticky sidebar).
 *
 * It only shows while the reader has no apply action on screen and is still
 * inside the opening: it stays away while the inline apply card (`inlineId`) is
 * in view, and from the end of the opening (`endId`) onwards, so it never covers
 * the footer. That keeps the page from stacking two fixed bars under a card that
 * already carries the same button.
 *
 * On phones it rests directly above the shell's bottom tab bar (3.5rem plus its
 * hairline and the safe area). From md up the tab bar is gone, so it rests on
 * the bottom edge and pads for the safe area itself.
 */
export function StickyApplyBar({
  inlineId,
  endId,
  notice,
  children,
}: Readonly<{
  /** Id of the inline apply card. The bar hides while it intersects the viewport. */
  inlineId: string;
  /** Id of a marker after the opening's content. The bar hides once it is reached or passed. */
  endId: string;
  /** Optional line above the action, such as an apply error. */
  notice?: ReactNode;
  children: ReactNode;
}>) {
  // Hidden until the observer has reported, so the bar never flashes over the inline card on load.
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const inline = document.getElementById(inlineId);
    const end = document.getElementById(endId);
    if (typeof IntersectionObserver === "undefined") return;
    let inlineVisible = false;
    let endReached = false;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === inline) inlineVisible = entry.isIntersecting;
        // Reached when on screen, and still reached once it has scrolled off the top.
        if (entry.target === end) endReached = entry.isIntersecting || entry.boundingClientRect.top < 0;
      }
      setShown(!inlineVisible && !endReached);
    });
    if (inline) observer.observe(inline);
    if (end) observer.observe(end);
    return () => observer.disconnect();
  }, [inlineId, endId]);

  return (
    <div
      // `invisible` also takes the button out of the tab order while the bar is away.
      aria-hidden={shown ? undefined : true}
      className={cn(
        // Above the member shell's tab bar (--shell-bottom-bar); flush with the bottom, clearing the
        // home indicator, where a screen has no tab bar. Without the shell, as before.
        "fixed inset-x-0 bottom-[var(--shell-bottom-bar,calc(3.5rem+1px+env(safe-area-inset-bottom)))] z-30 border-t border-border bg-white/95 px-4 py-2 pb-[calc(0.5rem+var(--shell-bottom-safe,0px))] backdrop-blur-md transition-[transform,opacity,visibility] duration-200 ease-out motion-reduce:transition-none md:bottom-0 md:pb-[calc(0.5rem+env(safe-area-inset-bottom))] lg:hidden",
        shown ? "visible translate-y-0 opacity-100" : "pointer-events-none invisible translate-y-2 opacity-0",
      )}
    >
      <div className="mx-auto max-w-2xl">
        {notice ? <div className="pb-1.5">{notice}</div> : null}
        <div className="flex items-center gap-3">{children}</div>
      </div>
    </div>
  );
}
