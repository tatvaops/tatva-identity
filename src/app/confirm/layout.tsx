import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { NOINDEX_ROBOTS } from "@/lib/domain/seo";

/**
 * Work confirmation links. Outside the (network) app shell: one task per
 * screen, opened from a WhatsApp message, often on a phone on site. Never
 * indexed: every link is private to one person.
 */
export const metadata: Metadata = {
  title: "Confirm work",
  description: "Confirm or decline a request to confirm someone's work on IDENTITI.",
  robots: NOINDEX_ROBOTS,
  referrer: "no-referrer",
};

export default function ConfirmLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-background text-foreground">
      <header className="border-b border-border bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/75">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="font-display text-xl font-semibold tracking-[0.08em] text-ink">
            IDENTITI
          </Link>
          <p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">Work confirmation</p>
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 pt-6 pb-10 focus:outline-none sm:px-6 sm:pt-10"
      >
        {children}
      </main>
    </div>
  );
}
