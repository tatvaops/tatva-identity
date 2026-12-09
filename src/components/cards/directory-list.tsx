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
        "directory-list divide-y divide-border/70 overflow-hidden rounded-2xl border border-border bg-white/95 shadow-[var(--shadow-card)]",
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
  "group relative flex min-h-[3.75rem] min-w-0 items-start gap-3 px-3.5 py-3 transition-[background-color,transform] duration-200 motion-reduce:transition-none before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-transparent before:transition-colors before:duration-200 hover:bg-brand/[0.045] hover:before:bg-brand focus-within:bg-brand/[0.045] focus-within:before:bg-brand active:scale-[0.997] motion-reduce:active:scale-100 sm:min-h-[4rem] sm:items-center sm:gap-3.5 sm:px-4 sm:py-3.5";

export const DIRECTORY_ROW_LINKED = cn(DIRECTORY_ROW, "cursor-pointer");

export const DIRECTORY_TITLE =
  "font-display block min-w-0 truncate text-[15px] font-semibold tracking-[-0.015em] text-foreground transition-colors group-hover:text-brand";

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
    <p className={cn("type-meta mt-0.5 line-clamp-1 text-muted-foreground", className)}>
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
          className="size-4 text-muted-foreground/70 transition-transform motion-reduce:transition-none group-hover:translate-x-0.5 group-hover:text-brand"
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
