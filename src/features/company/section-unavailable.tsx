"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Shown in place of a section whose read failed. A failed read returns no rows, and
 * that must never be presented as "nothing on record", so the section says so and
 * offers a retry instead of its empty state.
 */
export function SectionUnavailable({
  what,
  quiet = false,
  className,
}: Readonly<{
  /** Plain noun for the section, e.g. "projects" or "open roles". */
  what: string;
  /** One-line variant for tight spots such as the hero or the sidebar. */
  quiet?: boolean;
  className?: string;
}>) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const retry = () => startTransition(() => router.refresh());

  if (quiet) {
    return (
      <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5 text-text-secondary", className)} role="status">
        <span className="inline-flex min-w-0 items-start gap-1.5">
          <TriangleAlert className="mt-[3px] size-3.5 shrink-0 text-warning" aria-hidden />
          <span className="min-w-0">Couldn&apos;t load {what} right now.</span>
        </span>
        <button
          type="button"
          onClick={retry}
          disabled={pending}
          className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 sm:min-h-0"
        >
          {pending ? "Retrying…" : "Try again"}
        </button>
      </p>
    );
  }

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-2xl border border-warning/25 bg-white/95 px-4 py-3.5 shadow-[0_1px_2px_rgb(15_23_42/0.04)] sm:px-5",
        className,
      )}
      role="status"
      aria-live="polite"
    >
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-xl border border-warning/25 bg-white text-warning [&_svg]:size-[18px]"
      >
        <TriangleAlert strokeWidth={1.75} />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="type-card text-foreground">Couldn&apos;t load {what}</p>
        <p className="mt-1 max-w-lg text-sm leading-6 text-text-secondary">
          This part of the record did not load, so nothing is shown here. It does not mean there is nothing on record.
        </p>
        <button
          type="button"
          onClick={retry}
          disabled={pending}
          className="mt-2.5 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-sm font-medium text-foreground shadow-[0_1px_2px_rgb(15_23_42/0.06)] transition-[border-color,background-color] duration-150 hover:border-border-strong hover:bg-surface-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60 motion-reduce:transition-none sm:min-h-9"
        >
          <RotateCcw className={cn("size-3.5", pending && "motion-safe:animate-spin")} aria-hidden />
          {pending ? "Retrying…" : "Try again"}
        </button>
      </div>
    </div>
  );
}
