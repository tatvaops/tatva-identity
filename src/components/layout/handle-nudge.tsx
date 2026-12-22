"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, AtSign, X } from "lucide-react";
import { HANDLE_NUDGE_COOKIE, HANDLE_NUDGE_MAX_AGE } from "@/components/layout/shell-nav";

/**
 * "Choose your public link", for a member whose passport address still ends in the generated
 * code. Leads to the handle field in Settings. Dismissing it keeps it away for 30 days for this
 * member on this device (the server reads the cookie, so it does not flash back on the next page).
 */
export function HandleNudge({ profileId }: Readonly<{ profileId: string }>) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  function dismiss() {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${HANDLE_NUDGE_COOKIE}=${encodeURIComponent(profileId)}; Max-Age=${HANDLE_NUDGE_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
    setDismissed(true);
  }

  return (
    <aside
      aria-label="Your public link"
      className="mb-3.5 flex items-start gap-3 rounded-xl border border-brand/15 bg-[color-mix(in_srgb,var(--brand)_4%,white)] py-2.5 pl-3 pr-1.5 shadow-[var(--shadow-xs)] sm:mb-4 sm:items-center sm:py-2 sm:pl-4"
    >
      <span aria-hidden className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border border-brand/20 bg-white text-brand sm:mt-0">
        <AtSign className="size-4" strokeWidth={1.75} />
      </span>
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
        <p className="min-w-0 flex-1 text-sm leading-5">
          <span className="font-semibold text-foreground">Choose your public link.</span>{" "}
          <span className="text-text-secondary">
            Your passport address still ends in a generated code, which is hard to share or remember.
          </span>
        </p>
        <Link
          href="/settings#profile"
          className="group mt-0.5 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full text-sm font-semibold text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:mt-0 sm:min-h-9"
        >
          Choose your link
          <ArrowRight
            className="size-4 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
            aria-hidden
          />
        </Link>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss this reminder"
        className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground outline-none transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:size-9"
      >
        <X className="size-4" aria-hidden />
      </button>
    </aside>
  );
}
