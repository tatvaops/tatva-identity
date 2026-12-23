import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { BadgeCheck, ChevronRight, ShieldQuestion, Star } from "lucide-react";
import { PhotoFrame, SafeMediaImg } from "@/components/identity/media-photo";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Badge } from "@/components/ui/badge";
import { publicMediaUrl } from "@/lib/media/public-url";
import { cn } from "@/lib/utils";

/*
 * Shared presentation building blocks for passport-style profile pages
 * (professional, gig worker, service brand, product brand, company, project).
 * Pure presentation: no hooks, no data fetching, safe in server and client trees.
 */

/** Light drafting-paper fallback used when a cover image is missing or fails to load. */
const COVER_FALLBACK: CSSProperties = {
  backgroundColor: "color-mix(in srgb, var(--brand) 7%, #f6f7f9)",
  backgroundImage: [
    "linear-gradient(180deg, transparent 40%, rgb(255 255 255 / 0.55))",
    "linear-gradient(to right, color-mix(in srgb, var(--brand) 9%, transparent) 1px, transparent 1px)",
    "linear-gradient(to bottom, color-mix(in srgb, var(--brand) 9%, transparent) 1px, transparent 1px)",
  ].join(", "),
  backgroundSize: "100% 100%, 24px 24px, 24px 24px",
  backgroundPosition: "0 0, -1px -1px, -1px -1px",
};

/**
 * Cover band for identity headers. Fixed height (no layout shift). Without a usable
 * image it is a short band (64px, 80px from sm) with a quiet, light drafting grid instead
 * of an empty dark panel; the header's logo overlap (-mt-12 / -mt-14) still clears it.
 * An explicit height in `className` wins.
 */
export function ProfileCover({ src, className }: { src?: string | null; className?: string }) {
  const image = publicMediaUrl(src);
  return (
    <div
      className={cn(
        "relative overflow-hidden border-b border-border bg-surface-muted",
        image ? "h-36 sm:h-48 lg:h-60" : "h-16 sm:h-20",
        className,
      )}
      aria-hidden
    >
      <div className="absolute inset-0" style={COVER_FALLBACK} />
      {image ? <SafeMediaImg src={image} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
    </div>
  );
}

/**
 * Identity header shell: cover, avatar/logo, eyebrow + demo label, name (the page h1),
 * headline, meta, labelled evidence chips and the primary action row.
 */
export function IdentityHeader({
  cover,
  avatar,
  eyebrow,
  demoId,
  title,
  headline,
  meta,
  evidence,
  actions,
  children,
  footer,
}: {
  cover?: string | null;
  avatar: ReactNode;
  eyebrow: ReactNode;
  demoId: string;
  title: string;
  headline?: ReactNode;
  meta?: ReactNode;
  evidence?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section
      className="overflow-hidden rounded-xl border border-border bg-white shadow-[var(--shadow-card)] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500"
      aria-label={`${title} identity`}
    >
      <ProfileCover src={cover} />
      <div className="px-3.5 pb-3.5 sm:px-5 sm:pb-4 lg:px-6 lg:pb-5">
        <div className="relative -mt-12 sm:-mt-14">{avatar}</div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="type-micro text-brand">{eyebrow}</p>
          <DemoBadge id={demoId} />
        </div>
        <h1 className="mt-2 break-words font-display text-[clamp(1.85rem,3.5vw,2.75rem)] font-medium leading-[1.02] tracking-[-0.035em] text-foreground">
          {title}
        </h1>
        {headline ? (
          <div className="mt-1.5 max-w-2xl text-[15px] leading-6 text-text-secondary sm:mt-2 sm:text-base sm:leading-7">
            {headline}
          </div>
        ) : null}
        {meta ? <div className="mt-2">{meta}</div> : null}
        {evidence ? <div className="mt-2.5 sm:mt-3">{evidence}</div> : null}
        {children}
        {actions ? <div className="mt-3 sm:mt-3.5">{actions}</div> : null}
      </div>
      {footer}
    </section>
  );
}

/** Icon + text meta line (location, role, employer...). Empty entries are dropped. */
export function MetaLine({ items }: { items: { key: string; icon?: ReactNode; content: ReactNode | null | undefined | false }[] }) {
  const visible = items.filter((item) => Boolean(item.content));
  if (visible.length === 0) return null;
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
      {visible.map((item) => (
        <li key={item.key} className="inline-flex min-w-0 items-center gap-1.5">
          {item.icon ? <span className="shrink-0 text-muted-foreground [&_svg]:size-3.5" aria-hidden>{item.icon}</span> : null}
          <span className="min-w-0 break-words">{item.content}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Labelled evidence chips. Each chip names what was verified; when nothing is on file
 * the row says so plainly instead of hiding the section.
 */
export function EvidenceChips({
  items,
  emptyLabel = "No verification on file yet",
  extra,
}: {
  items: { key: string; label: string; show: boolean }[];
  emptyLabel?: string;
  extra?: ReactNode;
}) {
  const visible = items.filter((item) => item.show);
  return (
    <div className="min-w-0">
      <p className="type-micro text-muted-foreground">Trust labels</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
      {visible.map((item) => (
        <Badge key={item.key} variant="verify" className="px-2 py-1 text-xs">
          <BadgeCheck className="size-3.5" aria-hidden />
          {item.label}
        </Badge>
      ))}
      {visible.length === 0 ? (
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldQuestion className="size-3.5" aria-hidden />
          {emptyLabel}
        </span>
      ) : null}
      {extra}
      </div>
    </div>
  );
}

export type EvidenceStat = {
  label: string;
  value: string | null | undefined;
  hint?: string | null;
  /** Where the evidence is, such as the in-page anchor "#products". The value then links there. */
  href?: string;
};

/**
 * Proof strip built from real values only: items without a value are omitted, and the
 * whole strip disappears when nothing is evidenced yet. A stat with an `href` links to its
 * evidence, and the whole cell is the target (over 44px tall on phones).
 */
export function EvidenceStrip({ items, label = "Evidence summary" }: { items: EvidenceStat[]; label?: string }) {
  const visible = items.filter((item) => item.value != null && item.value !== "" && item.value !== "0");
  if (visible.length === 0) return null;
  return (
    <dl
      aria-label={label}
      className="grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-border px-3.5 py-3 sm:grid-cols-3 sm:gap-x-4 sm:gap-y-3 sm:px-5 sm:py-3.5 lg:flex lg:flex-wrap lg:gap-x-8 lg:px-6 lg:py-4"
    >
      {visible.map((item) => (
        <div key={item.label} className={cn("min-w-0", item.href && "relative")}>
          <dt className="type-micro">{item.label}</dt>
          <dd className="mt-1 break-words text-sm font-semibold tracking-tight text-foreground tabular-nums sm:text-base">
            {item.href ? (
              <Link
                href={item.href}
                className="group/stat inline-flex items-center gap-0.5 rounded-sm underline-offset-4 outline-none after:absolute after:-inset-1 after:rounded-md hover:text-brand hover:underline focus-visible:after:ring-2 focus-visible:after:ring-ring"
              >
                {item.value}
                <ChevronRight
                  className="size-3.5 text-muted-foreground transition-transform duration-150 group-hover/stat:translate-x-0.5 group-hover/stat:text-brand motion-reduce:transition-none"
                  aria-hidden
                />
                {item.href.startsWith("#") ? <span className="sr-only"> (see the evidence below)</span> : null}
              </Link>
            ) : (
              item.value
            )}
          </dd>
          {item.hint ? <dd className="mt-0.5 text-xs leading-5 text-muted-foreground">{item.hint}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

/**
 * Mobile-first action row: two-column grid of 44px targets on phones, a wrapped row from sm up.
 * Top-aligned from sm: every button is h-9 there, so one with a note under it (a Demo page's
 * disabled request) keeps its top level with its neighbours.
 */
export function ActionRow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-start",
        "[&>*]:min-w-0 [&_a]:h-11 [&_button]:h-11 sm:[&_a]:h-9 sm:[&_button]:h-9",
        "[&>a]:w-full [&>button]:w-full sm:[&>a]:w-auto sm:[&>button]:w-auto",
        // Long labels ("Sign in to connect") wrap onto two lines inside the 44px target at 320px.
        "[&>a]:whitespace-normal [&>button]:whitespace-normal [&>a]:px-2.5 [&>button]:px-2.5 [&>a]:text-center [&>button]:text-center [&>a]:leading-tight [&>button]:leading-tight",
        "sm:[&>a]:whitespace-nowrap sm:[&>button]:whitespace-nowrap sm:[&>a]:px-3.5 sm:[&>button]:px-3.5",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * A titled section inside a profile, brand or project page. The title is a plain h2
 * in the display face (type-title); uppercase eyebrows belong to page mastheads and
 * marketing sections only, so `eyebrow` is still accepted for compatibility but no
 * longer printed (it doubled labels such as "Choose by application" over "Product
 * families"). Boxed sections sit in a card and use the compact end of the scale.
 */
export function IdentitiSection({
  title,
  action,
  children,
  className,
  boxed = false,
  description,
  id,
}: {
  /** Accepted for compatibility; not rendered. */
  eyebrow?: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  boxed?: boolean;
  description?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={cn(
        "min-w-0 scroll-mt-24",
        boxed ? "rounded-xl border border-border bg-white p-3.5 shadow-[var(--shadow-xs)] sm:p-4" : "space-y-3 sm:space-y-3.5",
        className,
      )}
    >
      <div className={cn("flex flex-wrap items-end justify-between gap-x-3 gap-y-2", boxed && "mb-2.5 sm:mb-3")}>
        <div className="min-w-0">
          <h2 className={cn("type-title break-words text-foreground", boxed && "sm:text-[1.5rem]")}>{title}</h2>
          {description ? <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** Long-form text with a comfortable measure; keeps the author's paragraph breaks. */
export function ReadableText({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("max-w-[68ch] whitespace-pre-line break-words text-[15px] leading-6 text-text-secondary sm:leading-7", className)}>
      {children}
    </p>
  );
}

/** Two-column definition list for "at a glance" side panels. Rows without a value are dropped. */
export function FactList({ rows }: { rows: { label: string; value: ReactNode | null | undefined | false }[] }) {
  const visible = rows.filter((row) => Boolean(row.value));
  if (visible.length === 0) return null;
  return (
    <dl className="divide-y divide-border text-sm">
      {visible.map((row) => (
        <div key={row.label} className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-3 py-2.5 first:pt-0 last:pb-0">
          <dt className="text-muted-foreground">{row.label}</dt>
          <dd className="min-w-0 break-words font-medium text-foreground">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Media card frame with a fixed aspect ratio so grids never shift while images load. */
export function MediaCardImage({ src, alt, ratio = "aspect-[16/10]", children }: { src?: string | null; alt: string; ratio?: string; children?: ReactNode }) {
  return (
    <div className={cn("relative overflow-hidden", ratio)}>
      <PhotoFrame src={src} alt={alt} className="absolute inset-0 h-full w-full" />
      {children}
    </div>
  );
}

export function StarRating({ value, count }: { value: number | null; count?: number | null }) {
  if (value == null) return null;
  const filled = Math.round(Math.max(0, Math.min(5, value)));
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <span className="font-semibold tabular-nums text-foreground">{value.toFixed(1)}</span>
      <span className="flex text-warning" role="img" aria-label={`${value.toFixed(1)} out of 5`}>
        {Array.from({ length: 5 }, (_, index) => (
          <Star key={index} className={cn("size-3.5", index < filled ? "fill-current" : "text-border-strong")} aria-hidden />
        ))}
      </span>
      {count != null ? <span className="text-muted-foreground">{count} verified reviews</span> : null}
    </div>
  );
}

/**
 * Image-led hero with the identity text overlaid. Kept for compatibility; profile pages
 * now use IdentityHeader so text never depends on an image for contrast.
 */
export function OverlayHero({
  src,
  alt,
  children,
  action,
}: {
  src?: string | null;
  alt: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="relative h-48 overflow-hidden bg-ink sm:h-64 lg:h-72">
      <PhotoFrame src={src} alt={alt} className="absolute inset-0 h-full w-full" imgClassName="object-cover" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/30 to-transparent" />
      {action ? <div className="absolute right-4 top-4 z-10">{action}</div> : null}
      <div className="absolute bottom-5 left-5 right-5 z-10 text-white sm:bottom-7 sm:left-7">{children}</div>
    </div>
  );
}

export function formatInr(value: number) {
  if (value >= 10_000_000) return `${(value / 10_000_000).toFixed(1)}Cr`;
  if (value >= 100_000) return `${Math.round(value / 100_000)}L`;
  return value.toLocaleString("en-IN");
}

export function visibleAbout(about?: string | null) {
  if (!about) return "";
  return about
    .split(".")
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !part.toLowerCase().startsWith("demonstration profile"))
    .join(". ")
    .replace(/\s+/g, " ")
    .trim();
}

export function IdentitiChip({ children, active = false }: { children: ReactNode; active?: boolean }) {
  return (
    <Badge variant={active ? "brand" : "outline"} size="md">
      {children}
    </Badge>
  );
}
