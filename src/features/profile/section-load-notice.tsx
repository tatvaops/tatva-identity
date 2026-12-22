"use client";

import { useEffect, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { PROFILE_SECTION_ATTR } from "@/features/profile/section-load-parts";
import { RETRY_PARAM, retryHref, withoutRetryParam } from "@/features/profile/section-load";
import { cn } from "@/lib/utils";

/** How long a retry may take before we stop waiting to restore focus. */
const FOCUS_WAIT_MS = 30_000;

/**
 * When the retry succeeds this notice unmounts and focus would fall to <body>.
 * Watch the section's stable wrapper and, once the button is gone, focus the wrapper
 * so keyboard and screen-reader users land on the section that just loaded.
 */
function restoreFocusWhenReplaced(button: HTMLButtonElement) {
  const anchor = button.closest<HTMLElement>(`[${PROFILE_SECTION_ATTR}]`);
  if (!anchor) return;
  const observer = new MutationObserver(() => {
    if (anchor.contains(button)) return;
    observer.disconnect();
    window.clearTimeout(timer);
    const active = document.activeElement;
    // Only step in when focus was actually lost; never pull it from where the person moved it.
    if (!anchor.isConnected || (active && active !== document.body)) return;
    // A section that loaded with nothing to show takes no space: use the nearest one that does.
    const all = Array.from(document.querySelectorAll<HTMLElement>(`[${PROFILE_SECTION_ATTR}]`));
    const from = all.indexOf(anchor);
    const target = [...all.slice(from), ...all.slice(0, from).reverse()].find((node) => node.getClientRects().length > 0);
    target?.focus({ preventScroll: true });
  });
  const timer = window.setTimeout(() => observer.disconnect(), FOCUS_WAIT_MS);
  observer.observe(anchor, { childList: true, subtree: true });
}

/**
 * Compact, honest notice for one section of a profile whose read failed.
 * It replaces the "No ... yet" empty state: a failed read tells us nothing about
 * whether the section has content. Retry re-runs the server render in place, marked
 * as a retry so the page does not count it as another profile view.
 */
export function SectionLoadNotice({ what, className }: { what: string; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  // Keep the retry marker out of the address bar, so a copied or reloaded link is a normal visit.
  useEffect(() => {
    if (pending) return;
    const { pathname: path, search, hash } = window.location;
    if (!new URLSearchParams(search).has(RETRY_PARAM)) return;
    window.history.replaceState(window.history.state, "", `${withoutRetryParam(path, search)}${hash}`);
  }, [pending]);
  // A retry that worked unmounts this notice before the effect above can run again.
  useEffect(
    () => () => {
      const { pathname: path, search, hash } = window.location;
      if (!new URLSearchParams(search).has(RETRY_PARAM)) return;
      window.history.replaceState(window.history.state, "", `${withoutRetryParam(path, search)}${hash}`);
    },
    [],
  );

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-dashed border-border-strong bg-surface-muted px-3.5 py-3",
        className,
      )}
    >
      <TriangleAlert className="size-4 shrink-0 text-warning" strokeWidth={1.75} aria-hidden />
      <p className="min-w-0 flex-1 basis-48 text-sm leading-6 text-text-secondary">
        <span className="font-medium text-foreground">Couldn&rsquo;t load {what} right now.</span>{" "}
        This is a loading problem, not an empty section.
      </p>
      <button
        type="button"
        // aria-disabled, not disabled: a disabled button would drop keyboard focus mid-retry.
        aria-disabled={pending}
        onClick={(event) => {
          if (pending) return;
          restoreFocusWhenReplaced(event.currentTarget);
          const href = retryHref(pathname, window.location.search, Date.now());
          startTransition(() => router.replace(href, { scroll: false }));
        }}
        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-sm font-medium text-foreground shadow-[0_1px_2px_rgb(15_23_42/0.06)] transition-[border-color,background-color] duration-150 hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 aria-disabled:opacity-60 motion-reduce:transition-none sm:min-h-9"
      >
        <RotateCcw className={cn("size-3.5", pending && "motion-safe:animate-spin")} aria-hidden />
        {pending ? "Retrying" : "Retry"}
      </button>
    </div>
  );
}
