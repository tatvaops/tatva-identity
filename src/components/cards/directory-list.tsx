import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Dense platform directory list — one bordered stack of rows.
 * Replaces sparse grid-of-empty-cards across public listings.
 */
export function DirectoryList({
  children,
  className,
  "aria-label": ariaLabel,
}: Readonly<{ children: ReactNode; className?: string; "aria-label"?: string }>) {
  return (
    <ul
      aria-label={ariaLabel}
      className={cn(
        "directory-list divide-y divide-border overflow-hidden rounded-xl border border-border bg-white shadow-[var(--shadow-card)]",
        className,
      )}
    >
      {children}
    </ul>
  );
}

export function DirectoryListItem({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  return <li className={cn("min-w-0", className)}>{children}</li>;
}

export const DIRECTORY_ROW =
  "group relative flex min-h-16 min-w-0 items-start gap-3 px-3.5 py-3 transition-colors duration-150 ease-out motion-reduce:transition-none hover:bg-[color-mix(in_srgb,var(--foreground)_2.5%,white)] has-[:focus-visible]:bg-[color-mix(in_srgb,var(--brand)_4%,white)] active:bg-[color-mix(in_srgb,var(--foreground)_4.5%,white)] sm:items-center sm:gap-3.5 sm:px-4 sm:py-3.5";

export const DIRECTORY_ROW_LINKED = cn(DIRECTORY_ROW, "cursor-pointer");

export const DIRECTORY_TITLE =
  "block min-w-0 truncate text-[15px] font-semibold leading-snug tracking-[-0.015em] text-foreground transition-colors duration-150 motion-reduce:transition-none group-hover:text-brand";

/**
 * Title that may wrap to two lines on phones, for rows whose names share a long
 * prefix and would otherwise truncate to the same text. One line from `sm` up.
 */
export const DIRECTORY_TITLE_WRAP =
  "min-w-0 break-words line-clamp-2 text-[15px] font-semibold leading-snug tracking-[-0.015em] text-foreground transition-colors duration-150 motion-reduce:transition-none group-hover:text-brand sm:line-clamp-1";

export const DIRECTORY_STRETCH =
  "after:absolute after:inset-0 after:z-0 focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring";

export const DIRECTORY_ABOVE = "relative z-10";

export function DirectoryMeta({
  items,
  className,
}: Readonly<{
  items: Array<string | null | false | undefined>;
  className?: string;
}>) {
  const visible = items.filter((item): item is string => Boolean(item && String(item).trim()));
  if (visible.length === 0) return null;
  return (
    <p className={cn("type-meta mt-0.5 line-clamp-1", className)}>
      {visible.join(" · ")}
    </p>
  );
}

export function DirectoryTrailing({
  children,
  showChevron = true,
}: Readonly<{ children?: ReactNode; showChevron?: boolean }>) {
  return (
    <div className={cn("ml-auto flex shrink-0 items-center gap-2", DIRECTORY_ABOVE)}>
      {children}
      {showChevron ? (
        <ChevronRight
          className="size-4 text-muted-foreground/50 transition-[transform,color] duration-150 ease-out motion-reduce:transition-none group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:group-hover:translate-x-0"
          aria-hidden
        />
      ) : null}
    </div>
  );
}

export function DirectoryLinkRow({
  href,
  children,
  className,
}: Readonly<{ href: string; children: ReactNode; className?: string }>) {
  return (
    <Link href={href} className={cn(DIRECTORY_ROW_LINKED, className)}>
      {children}
    </Link>
  );
}
