import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Check, LockKeyhole, type LucideIcon } from "lucide-react";
import { SafeMediaImg } from "@/components/identity/media-photo";
import { OrgMonogram } from "@/components/identity/visuals";
import { Button } from "@/components/ui/button";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";
import { KeepCurrentInView } from "@/components/ui/keep-current-in-view";
import { publicMediaUrl } from "@/lib/media/public-url";
import { cn } from "@/lib/utils";

/**
 * Shared presentation kit for the utility pages (search, notifications, forum,
 * services, skills, applications, reports): a light masthead, link pills with
 * counts, media marks with a quiet fallback, and the signed-out gate.
 * Server-safe: no hooks, no data fetching.
 */

/* ------------------------------------------------------------------ */
/* Masthead                                                            */
/* ------------------------------------------------------------------ */

export function UtilityHead({
  eyebrow,
  title,
  body,
  action,
  children,
  className,
}: Readonly<{
  /** Eyebrow above the title. Leave out on a member's own pages (reports, applications). */
  eyebrow?: string;
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
}>) {
  // One masthead across the site: the directories' DirectoryMasthead, with the page's own action
  // styling kept (quiet) and no rule, since these pages put their tabs or filters right under it.
  return (
    <DirectoryMasthead micro={eyebrow} title={title} body={body} actionTone="quiet" rule={false} tabs={children} className={className}>
      {action}
    </DirectoryMasthead>
  );
}

/** Tabular number in the foreground colour, for counts inside a masthead sentence. */
export function Count({ value }: Readonly<{ value: number }>) {
  return <span className="font-semibold text-foreground">{value.toLocaleString("en-IN")}</span>;
}

export function plural(count: number, one: string, many = `${one}s`) {
  return count === 1 ? one : many;
}

/* ------------------------------------------------------------------ */
/* Section + surfaces                                                  */
/* ------------------------------------------------------------------ */

/** White hairline card: 12px radius, very soft shadow. */
export const SURFACE =
  "rounded-xl border border-border bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04),0_8px_24px_-16px_rgb(15_23_42/0.08)]";

export const SURFACE_HOVER =
  "transition-[border-color,box-shadow] duration-150 ease-out hover:border-border-strong hover:shadow-[0_1px_2px_rgb(15_23_42/0.05),0_12px_28px_-16px_rgb(15_23_42/0.14)] motion-reduce:transition-none";

export const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

/** Section title row: 18px semibold sans, optional count and trailing link. */
export function SectionHead({
  id,
  title,
  count,
  href,
  hrefLabel,
}: Readonly<{ id?: string; title: string; count?: number | null; href?: string; hrefLabel?: string }>) {
  return (
    <div className="mb-2.5 flex min-w-0 items-baseline justify-between gap-3">
      <h2 id={id} className="min-w-0 truncate text-lg font-semibold tracking-[-0.015em] text-foreground">
        {title}
        {typeof count === "number" ? (
          <span className="ml-2 text-[13px] font-normal tabular-nums text-muted-foreground">
            {count.toLocaleString("en-IN")}
          </span>
        ) : null}
      </h2>
      {href && hrefLabel ? (
        <Link
          href={href}
          className={cn(
            "inline-flex min-h-11 shrink-0 items-center gap-1 rounded-sm text-[13px] font-medium text-brand hover:underline sm:min-h-0",
            FOCUS_RING,
          )}
        >
          {hrefLabel}
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Link pills (GET filters that are links, not tabs)                    */
/* ------------------------------------------------------------------ */

export type PillItem = { href: string; label: string; count?: number | null; active: boolean };

/**
 * Horizontal, scrollable row of filter links. `rail` turns it into a vertical
 * list from the lg breakpoint so it can sit beside results.
 */
export function PillNav({
  items,
  label,
  rail = false,
  className,
}: Readonly<{ items: ReadonlyArray<PillItem>; label: string; rail?: boolean; className?: string }>) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden",
        rail && "lg:overflow-visible",
        className,
      )}
    >
      <ul className={cn("flex min-w-max items-center gap-1.5", rail && "lg:min-w-0 lg:flex-col lg:items-stretch lg:gap-0.5")}>
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              scroll={false}
              aria-current={item.active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors duration-150 ease-out motion-reduce:transition-none sm:min-h-9 sm:px-3",
                FOCUS_RING,
                rail && "lg:flex lg:min-h-9 lg:justify-between lg:rounded-lg lg:border-transparent lg:px-2.5",
                item.active
                  ? cn(
                      "border-foreground bg-foreground font-medium text-white",
                      rail && "lg:border-transparent lg:bg-[color-mix(in_srgb,var(--brand)_8%,white)] lg:text-brand",
                    )
                  : cn(
                      "border-border bg-white text-text-secondary hover:border-border-strong hover:text-foreground",
                      rail && "lg:bg-transparent lg:hover:border-transparent lg:hover:bg-white",
                    ),
              )}
            >
              <span>{item.label}</span>
              {typeof item.count === "number" ? (
                <span
                  className={cn(
                    "text-xs tabular-nums",
                    item.active ? cn("text-white/75", rail && "lg:text-brand/80") : "text-muted-foreground",
                  )}
                >
                  {item.count.toLocaleString("en-IN")}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
      <KeepCurrentInView current={items.find((item) => item.active)?.href ?? ""} />
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* Media                                                               */
/* ------------------------------------------------------------------ */

const MARK_SIZES = { sm: 40, md: 44 } as const;

/**
 * Organisation mark for utility rows: the shared OrgMonogram (brand-tinted tile,
 * sans initials), covered by the real logo when one is on file. Decorative: the
 * name sits beside it.
 */
export function OrgMark({
  name,
  src,
  size = "md",
  className,
}: Readonly<{ name: string; src?: string | null; size?: keyof typeof MARK_SIZES; className?: string }>) {
  return <OrgMonogram name={name} src={src} size={MARK_SIZES[size]} className={className} />;
}

const THUMB_FALLBACK = {
  backgroundColor: "color-mix(in srgb, var(--brand) 5%, #f6f7fa)",
  backgroundImage:
    "linear-gradient(to right, color-mix(in srgb, var(--brand) 8%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--brand) 8%, transparent) 1px, transparent 1px)",
  backgroundSize: "14px 14px",
} as const;

/** Fixed 4:3 thumbnail. Shows the real photo when there is one, otherwise a light drafting grid (never text). */
export function Thumb({ src, className }: Readonly<{ src?: string | null; className?: string }>) {
  const image = publicMediaUrl(src);
  return (
    <span
      aria-hidden
      className={cn("relative block aspect-[4/3] w-[4.5rem] shrink-0 overflow-hidden rounded-lg border border-border sm:w-24", className)}
      style={THUMB_FALLBACK}
    >
      {image ? <SafeMediaImg src={image} alt="" className="absolute inset-0 size-full object-cover" /> : null}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Signed-out gate                                                     */
/* ------------------------------------------------------------------ */

/**
 * What a signed-out visitor sees on a private page: what the page holds, why it
 * needs a session, one sign-in action and a public way onward. Nothing here
 * depends on member data.
 */
export function SignInGate({
  eyebrow,
  title,
  body,
  next,
  points,
  icon: Icon = LockKeyhole,
  browse,
}: Readonly<{
  eyebrow: string;
  title: string;
  body: string;
  /** Path to return to after sign-in. */
  next: string;
  /** Plain statements of what the page shows once signed in. */
  points: ReadonlyArray<string>;
  icon?: LucideIcon;
  browse?: { href: string; label: string };
}>) {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <UtilityHead eyebrow={eyebrow} title={title} body={body} />
      <section className={cn(SURFACE, "overflow-hidden")} aria-labelledby="sign-in-gate-title">
        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:gap-5 sm:p-6">
          <span
            aria-hidden
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-[color-mix(in_srgb,var(--brand)_7%,white)] text-brand"
          >
            <Icon className="size-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="sign-in-gate-title" className="text-lg font-semibold tracking-[-0.015em] text-foreground">
              Sign in to see this page
            </h2>
            <p className="mt-1 max-w-xl text-sm leading-6 text-text-secondary">
              This page is private to your account. Sign in with your mobile number and you return here.
            </p>
            <ul className="mt-3.5 space-y-2">
              {points.map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-sm leading-6 text-text-secondary">
                  <Check className="mt-1 size-4 shrink-0 text-success" aria-hidden />
                  <span className="min-w-0">{point}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-col gap-2.5 min-[420px]:flex-row min-[420px]:items-center">
              <Button asChild className="h-11 px-5 font-semibold sm:h-10">
                <Link href={`/auth/sign-in?next=${encodeURIComponent(next)}`}>Sign in</Link>
              </Button>
              {browse ? (
                <Button asChild variant="outline" className="h-11 px-5 sm:h-10">
                  <Link href={browse.href}>{browse.label}</Link>
                </Button>
              ) : null}
            </div>
          </div>
        </div>
        <p className="border-t border-border bg-surface-muted/50 px-4 py-2.5 text-[13px] leading-5 text-muted-foreground sm:px-6">
          New here? The first sign-in creates your IDENTITI profile.
        </p>
      </section>
    </div>
  );
}
