import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import Link from "next/link";
import { CircleDashed, House, Inbox, RotateCcw, SearchX, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { publicErrorMessage } from "@/lib/public-error";

type EmptyStateIcon = LucideIcon | ReactElement | null | false;

/** Picks a calm default glyph from the copy so 100+ call sites get an icon without changes. */
function defaultIconFor(title: string): LucideIcon {
  if (/\b(match|matched|matches|found|results?|search)\b/i.test(title)) return SearchX;
  if (/\b(message|messages|conversation|conversations|notification|notifications|inbox|requests?|invites?)\b/i.test(title)) {
    return Inbox;
  }
  return CircleDashed;
}

/** Soft hairline tile that frames a state glyph. */
function StateIconTile({ icon, tone = "neutral" }: Readonly<{ icon: ReactElement | LucideIcon; tone?: "neutral" | "alert" }>) {
  const Icon = icon as LucideIcon;
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-xl border bg-[linear-gradient(180deg,#ffffff_0%,color-mix(in_srgb,var(--foreground)_3%,white)_100%)] shadow-[0_1px_2px_rgb(15_23_42/0.05),inset_0_1px_0_rgb(255_255_255/0.9)] [&_svg]:size-[18px]",
        tone === "alert" ? "border-warning/25 text-warning" : "border-border text-muted-foreground",
      )}
    >
      {isValidElement(icon) ? icon : <Icon strokeWidth={1.75} />}
    </span>
  );
}

export function EmptyState({
  title,
  body,
  action,
  className,
  icon,
}: Readonly<{
  title: string;
  body: string;
  action?: ReactNode;
  className?: string;
  /** Optional glyph: a lucide icon component or element. `null`/`false` hides the tile. */
  icon?: EmptyStateIcon;
}>) {
  const glyph = icon === undefined ? defaultIconFor(title) : icon;
  return (
    <div
      className={cn(
        "flex items-start gap-3.5 rounded-2xl border border-border bg-white/95 px-4 py-4 text-left shadow-[0_1px_2px_rgb(15_23_42/0.04)] motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200 sm:gap-4 sm:px-5 sm:py-5",
        className,
      )}
      role="status"
      aria-live="polite"
    >
      {glyph ? <StateIconTile icon={glyph} /> : null}
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="type-card text-foreground">{title}</p>
        <p className="mt-1 max-w-lg text-sm leading-6 text-text-secondary">{body}</p>
        {action ? <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-2">{action}</div> : null}
      </div>
    </div>
  );
}

/**
 * How an error state sits on the page.
 * - "page": it replaces the whole page body. Renders the page's single h1, centred in a block
 *   about as tall as the space between the header and the footer.
 * - "inline": the page already has its own heading. Compact card with an h2.
 * - "auto" (default): compact card with an h2 that takes the full-page layout in CSS whenever
 *   the surrounding <main> has no visible h1 (a visually hidden `sr-only` h1 does not count), so
 *   call sites that return only this notice still get a proper page state. Auto cannot know its
 *   heading level on the server, so it stays an h2: pass "page" where the notice is the whole page.
 *
 * The footer needs no help from here: AppShell is a viewport-tall column whose <main> takes the
 * spare height, so the footer sits at the bottom on every short page. The full-page layout keeps
 * its own min-height only to centre the message in that space (it can be nested at any depth, so
 * it cannot simply fill <main>); the heights are a little under the real gap, never over it.
 */
export type ErrorStateVariant = "auto" | "page" | "inline";

/** Heading element for a variant: only an explicit full-page state may own the h1. */
export function errorStateHeadingTag(variant: ErrorStateVariant): "h1" | "h2" {
  return variant === "page" ? "h1" : "h2";
}

/** Default heading. Only an explicit full-page state may claim that the whole page failed. */
export function errorStateDefaultTitle(variant: ErrorStateVariant): string {
  if (variant === "page") return "Couldn't load this page";
  if (variant === "inline") return "Couldn't load this section";
  // Auto usually sits under a page heading, filters and side panels that did load.
  return "Couldn't load this";
}

export function ErrorState({
  title,
  message,
  onRetry,
  variant = "auto",
  retryHref = "",
  homeHref = "/",
  className,
}: Readonly<{
  title?: string;
  message?: string;
  /** Client retry (error boundaries). Without it, "Try again" is a plain link that reloads the URL. */
  onRetry?: () => void;
  variant?: ErrorStateVariant;
  /** Where the no-JS retry link points. The empty default resolves to the current URL, query included. */
  retryHref?: string;
  /** Pass null to drop the home link (for example inside a small panel). */
  homeHref?: string | null;
  className?: string;
}>) {
  const heading = title ?? errorStateDefaultTitle(variant);
  return (
    <div
      data-error-state=""
      data-variant={variant}
      className={cn(
        // Spans the content column, like the rest of the full-width layout; the text keeps its measure.
        "mb-4 flex w-full items-start gap-3 rounded-xl border border-border bg-white px-4 py-4 text-left shadow-[0_1px_2px_rgb(15_23_42/0.04)] motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200 sm:px-5",
        // Full-page layout: explicit, or auto inside a <main> that has no visible h1 of its own.
        "[&:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])]:mx-auto [&:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])]:mb-0 [&:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])]:min-h-[max(22rem,calc(100dvh-24.5rem))] [&:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])]:max-w-none [&:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])]:flex-col [&:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])]:items-center [&:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])]:justify-center [&:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])]:gap-0 [&:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])]:rounded-none [&:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])]:border-0 [&:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])]:bg-transparent [&:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])]:px-0 [&:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])]:py-8 [&:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])]:text-center [&:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])]:shadow-none md:[&:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])]:min-h-[max(24rem,calc(100dvh-18.75rem))]",
        className,
      )}
      role="alert"
    >
      {/*
        A failed load must not be indexed as an empty page. React moves this into <head>, but on
        routes that stream behind a loading.tsx boundary the server HTML carries it in <body> and
        it reaches <head> only once the client runs. That covers crawlers that render JavaScript;
        a guaranteed tag needs `robots: { index: false }` from the route's generateMetadata.
      */}
      <meta name="robots" content="noindex" />
      <span className="contents [:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])_&]:[&>span]:size-12 [:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])_&]:[&>span]:rounded-2xl [:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])_&]:[&_svg]:size-5">
        <StateIconTile icon={<TriangleAlert strokeWidth={1.75} />} tone="alert" />
      </span>
      <div className="min-w-0 flex-1 pt-0.5 [:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])_&]:flex-none [:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])_&]:pt-0">
        {createElement(
          errorStateHeadingTag(variant),
          {
            className:
              "text-sm font-semibold tracking-[-0.01em] text-foreground [:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])_&]:mt-5 [:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])_&]:type-display [:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])_&]:text-[1.75rem] sm:[:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])_&]:text-[2.25rem]",
          },
          heading,
        )}
        <p className="mt-0.5 max-w-2xl text-sm leading-6 text-text-secondary [:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])_&]:mx-auto [:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])_&]:mt-3 [:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])_&]:max-w-md [:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])_&]:text-[15px] [:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])_&]:leading-7">
          {publicErrorMessage(message)}
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2 [:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])_&]:mt-6 [:is([data-variant=page],main:not(:has(h1:not(.sr-only)))_[data-variant=auto])_&]:justify-center">
          {onRetry ? (
            <button type="button" className={RETRY_CLASS} onClick={onRetry}>
              <RotateCcw className="size-3.5" aria-hidden />
              Try again
            </button>
          ) : (
            // Plain anchor on purpose: a full reload of the same URL works without JavaScript
            // and skips the client router cache that may hold the failed render.
            <a href={retryHref} className={RETRY_CLASS}>
              <RotateCcw className="size-3.5" aria-hidden />
              Try again
            </a>
          )}
          {homeHref ? (
            <Link
              href={homeHref}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-text-secondary transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none sm:min-h-9"
            >
              <House className="size-3.5" aria-hidden />
              Go to home
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}

const RETRY_CLASS =
  "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-sm font-medium text-foreground shadow-[0_1px_2px_rgb(15_23_42/0.06)] transition-[border-color,background-color] duration-150 hover:border-border-strong hover:bg-[color-mix(in_srgb,var(--foreground)_2.5%,white)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none sm:min-h-9";

/**
 * Directory/page data notice.
 * - Missing Supabase env → soft setup copy (not a hard crash banner).
 * - Configured but fetch failed with nothing usable → one ErrorState with retry and a way home.
 * Pass error=null when rows rendered (use hardDirectoryError) so empty states
 * stay empty-only and partial pages never dual-banner.
 * `variant`: "page" when this notice is everything the page returns (it then owns the h1),
 * "inline" under an existing page heading. See ErrorStateVariant for the default.
 */
export function QueryNotice({
  configured,
  error,
  variant,
  title,
}: Readonly<{ configured: boolean; error: string | null; variant?: ErrorStateVariant; title?: string }>) {
  if (!configured) {
    return (
      <p
        className="mb-4 rounded-lg border border-dashed border-border-strong bg-white/60 px-3.5 py-2.5 text-sm leading-6 text-muted-foreground"
        role="status"
        aria-live="polite"
      >
        Live data requires Supabase. Set <code className="font-mono text-[12px] text-foreground">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
        <code className="font-mono text-[12px] text-foreground">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, then apply supabase/migrations.
      </p>
    );
  }
  if (error) return <ErrorState message={error} variant={variant} title={title} />;
  return null;
}
