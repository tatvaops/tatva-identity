import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { publicErrorMessage } from "@/lib/public-error";

export function EmptyState({
  title,
  body,
  action,
  className,
}: Readonly<{
  title: string;
  body: string;
  action?: ReactNode;
  className?: string;
}>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-white/95 px-3.5 py-4 text-left shadow-[var(--shadow-xs)] motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-500 sm:px-4 sm:py-5",
        className,
      )}
      role="status"
      aria-live="polite"
    >
      <p className="type-card text-foreground">{title}</p>
      <p className="mt-1.5 max-w-lg text-sm leading-6 text-text-secondary">{body}</p>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = "Couldn't load this page",
  message,
  onRetry,
}: Readonly<{
  title?: string;
  message?: string;
  onRetry?: () => void;
}>) {
  return (
    <div
      className="mx-auto max-w-xl rounded-lg border border-border bg-white px-3.5 py-4 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500 sm:px-4 sm:py-5"
      role="alert"
    >
      <p className="type-micro text-brand">IDENTITI</p>
      <p className="type-card mt-1.5 text-foreground sm:text-lg">{title}</p>
      <p className="mt-1.5 max-w-lg text-sm leading-6 text-text-secondary">{publicErrorMessage(message)}</p>
      {onRetry ? (
        <button
          type="button"
          className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
          onClick={onRetry}
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}

/**
 * Directory/page data notice.
 * - Missing Supabase env → soft setup copy (not a hard crash banner).
 * - Configured but fetch failed → ErrorState once (honest failure; never a blank page).
 * Callers that still have usable rows should pass error=null and keep rendering.
 */
export function QueryNotice({ configured, error }: Readonly<{ configured: boolean; error: string | null }>) {
  if (!configured) {
    return (
      <p className="mb-4 text-sm text-muted-foreground" role="status" aria-live="polite">
        Live data requires Supabase. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY, then apply
        supabase/migrations.
      </p>
    );
  }
  if (error) return <ErrorState message={error} />;
  return null;
}
