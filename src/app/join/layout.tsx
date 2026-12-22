import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { NOINDEX_ROBOTS } from "@/lib/domain/seo";

/**
 * Team invite links (/join/<token>). Outside the (network) app shell: one task
 * per screen, opened from a WhatsApp message or a QR code on site, usually on a
 * phone. Never indexed, and the token never leaves in a Referer header.
 */
export const metadata: Metadata = {
  title: "Team invite",
  description: "Join a team on IDENTITI.",
  robots: NOINDEX_ROBOTS,
  referrer: "no-referrer",
};

export default function JoinLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-white text-foreground">
      <header className="border-b border-border bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/75">
        <div className="mx-auto flex w-full max-w-md items-center justify-between gap-3 px-4 py-3 sm:max-w-lg">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center font-display text-xl font-semibold tracking-[0.08em] text-ink focus-visible:rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            IDENTITI
          </Link>
          <p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">Team invite</p>
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-5 pb-10 focus:outline-none sm:max-w-lg sm:pt-10"
      >
        {children}
      </main>
    </div>
  );
}
