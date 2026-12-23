import type { Metadata } from "next";
import type { ReactNode } from "react";
import { IdentitiLockup } from "@/components/brand/identiti-mark";
import { NOINDEX_ROBOTS } from "@/lib/domain/seo";

/**
 * Site gate check. Deliberately outside the (network) app shell: no
 * navigation, no session UI, one task per screen. White stage and ink text for
 * reading outdoors. Never indexed: the canonical page is the public passport.
 */
export const metadata: Metadata = {
  title: "Gate check",
  description: "Check an IDENTITI passport at a site gate.",
  robots: NOINDEX_ROBOTS,
};

export default function VerifyGateLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-white text-ink">
      <header className="border-b-2 border-ink/10">
        <div className="mx-auto flex w-full max-w-md items-center justify-between gap-3 px-4 py-3">
          {/* The brand lockup every other page carries, without the home link: this screen has no navigation. */}
          <IdentitiLockup size="nav" />
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#374151]">Site gate check</p>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-5 focus:outline-none">
        {children}
      </main>
    </div>
  );
}
