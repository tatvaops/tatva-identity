import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { adminPageCount, adminPageHref } from "@/features/admin/admin-list";

export function adminDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

export function AdminStat({
  label,
  value,
  hint,
  href,
  tone,
}: {
  label: string;
  value: number | string;
  hint?: string;
  href?: string;
  tone?: "default" | "warn" | "ok";
}) {
  const inner = (
    <div
      className={cn(
        "rounded-2xl border border-border bg-white px-4 py-4 shadow-[var(--shadow-xs)] transition-[transform,box-shadow,border-color] hover:-translate-y-px hover:border-border-strong hover:shadow-[var(--shadow-md)]",
        tone === "warn" && "border-warning/30 bg-warning/5",
        tone === "ok" && "border-success/30",
      )}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
      <p className="mt-2 font-display text-[1.85rem] font-medium leading-none tracking-[-0.04em] text-ink tabular-nums">{value}</p>
      {hint ? <p className="mt-2 text-xs leading-5 text-muted-foreground">{hint}</p> : null}
    </div>
  );
  if (href) {
    return (
      <Link
        href={href}
        className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {inner}
      </Link>
    );
  }
  return inner;
}

export function AdminHeader({
  title,
  body,
  badge,
  back,
}: {
  title: string;
  body: string;
  badge?: ReactNode;
  /** Optional console parent link shown above the title. */
  back?: { href: string; label: string };
}) {
  return (
    <header className="relative mb-6 overflow-hidden rounded-[22px] bg-[#0b1224] px-5 py-6 text-white shadow-[0_24px_60px_-36px_rgba(11,18,36,0.9)] sm:px-7 sm:py-7">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(36,55,212,0.55),transparent_58%)]"
        aria-hidden
      />
      <div className="relative">
        {back ? (
          <p className="mb-3">
            <Link href={back.href} className="text-sm font-medium text-white/70 hover:text-white hover:underline">
              ← {back.label}
            </Link>
          </p>
        ) : (
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/50">Operations</p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h1 className="font-display text-[clamp(1.7rem,3vw,2.45rem)] font-medium leading-[1.05] tracking-[-0.035em] text-white">
            {title}
          </h1>
          {badge}
        </div>
        <p className="mt-3 max-w-2xl text-[15px] leading-7 text-white/72">{body}</p>
      </div>
    </header>
  );
}

/** Compact in-page jumps for long operator detail screens. */
export function AdminSectionNav({
  items,
}: Readonly<{
  items: ReadonlyArray<{ href: string; label: string }>;
}>) {
  if (items.length === 0) return null;
  return (
    <nav aria-label="On this page" className="mb-6 flex gap-2 overflow-x-auto pb-1">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="inline-flex h-9 shrink-0 items-center rounded-full border border-border bg-white px-3.5 text-sm font-medium text-foreground shadow-[var(--shadow-xs)] hover:border-border-strong hover:text-brand"
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export function AdminSearch({
  action,
  defaultValue,
  placeholder,
  label = "Search",
  hidden,
}: {
  action: string;
  defaultValue?: string;
  placeholder: string;
  label?: string;
  /** Other filters to keep when searching (for example the status tab). Searching always returns to page 1. */
  hidden?: Readonly<Record<string, string | undefined>>;
}) {
  const clearParams = new URLSearchParams();
  for (const [name, value] of Object.entries(hidden ?? {})) {
    if (value) clearParams.set(name, value);
  }
  const clearQs = clearParams.toString();
  const clearHref = clearQs ? `${action}?${clearQs}` : action;
  return (
    <form action={action} role="search" className="mb-4 flex max-w-xl flex-wrap gap-2">
      {Object.entries(hidden ?? {}).map(([name, value]) =>
        value ? <input key={name} type="hidden" name={name} value={value} /> : null,
      )}
      <Input type="search" name="q" defaultValue={defaultValue} placeholder={placeholder} aria-label={label} className="flex-1" />
      <Button type="submit" variant="outline">
        Search
      </Button>
      {defaultValue ? (
        <Button type="button" variant="ghost" asChild>
          <Link href={clearHref}>Clear</Link>
        </Button>
      ) : null}
    </form>
  );
}

export function AdminPager({
  page,
  total,
  pageSize,
  href,
  query,
  params,
  pageParam = "page",
  label = "Pages",
}: {
  page: number;
  total: number;
  pageSize: number;
  href: string;
  query?: string;
  /** Other query params to keep on the links (status, the other list's page). */
  params?: Readonly<Record<string, string | undefined>>;
  pageParam?: string;
  label?: string;
}) {
  const pages = adminPageCount(total, pageSize);
  if (pages <= 1 && page <= 1) return null;
  const keep = { ...params, q: query || params?.q };
  const linkFor = (next: number) => adminPageHref(href, keep, pageParam, next);
  const current = Math.min(page, pages);
  return (
    <nav aria-label={label} className="mt-4 flex flex-wrap items-center gap-3 text-sm">
      {page > 1 ? (
        <>
          {pages > 2 ? (
            <Link href={linkFor(1)} className="text-primary hover:underline">
              First
            </Link>
          ) : null}
          <Link href={linkFor(Math.min(page - 1, pages))} className="text-primary hover:underline" rel="prev">
            Previous
          </Link>
        </>
      ) : null}
      <span className="text-muted-foreground" aria-current="page">
        Page {current} of {pages} · {total} {total === 1 ? "row" : "rows"}
      </span>
      {page < pages ? (
        <>
          <Link href={linkFor(page + 1)} className="text-primary hover:underline" rel="next">
            Next
          </Link>
          {pages > 2 ? (
            <Link href={linkFor(pages)} className="text-primary hover:underline">
              Last
            </Link>
          ) : null}
        </>
      ) : null}
    </nav>
  );
}

/** Compact verification / trust badges; shows an em dash when none apply. */
export function AdminFlagCell({
  flags,
}: Readonly<{
  flags: ReadonlyArray<{ show: boolean; label: string; variant?: "verify" | "success" | "primary" | "warning" }>;
}>) {
  const visible = flags.filter((flag) => flag.show);
  if (visible.length === 0) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {visible.map((flag) => (
        <Badge key={flag.label} variant={flag.variant ?? "outline"}>
          {flag.label}
        </Badge>
      ))}
    </div>
  );
}

export function AdminTable({
  headers,
  caption,
  children,
  minWidthClassName = "min-w-[720px]",
  stickyActions = true,
}: {
  headers: string[];
  /** What the table lists. Read by screen readers and used to label the scroll region. */
  caption: string;
  children: ReactNode;
  minWidthClassName?: string;
  /** Keep the last column (usually Actions) pinned while scrolling sideways. */
  stickyActions?: boolean;
}) {
  return (
    <div className="relative">
      <div
        className="overflow-x-auto border border-border bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        role="region"
        aria-label={caption}
        tabIndex={0}
      >
        <table className={cn("w-full text-left text-sm", minWidthClassName)}>
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 z-20 border-b border-border bg-surface-muted text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
            <tr>
              {headers.map((header, index) => {
                const isAction = stickyActions && index === headers.length - 1;
                return (
                  <th
                    key={`${header || "actions"}-${index}`}
                    scope="col"
                    className={cn(
                      "px-3 py-2.5 font-medium",
                      isAction && "sticky right-0 z-30 bg-surface-muted text-right shadow-[-6px_0_8px_-6px_rgba(17,26,66,0.12)]",
                    )}
                  >
                    {header || <span className="sr-only">Actions</span>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody
            className={cn(
              "divide-y divide-border [&_tr:hover]:bg-surface-muted",
              stickyActions &&
                "[&_td:last-child]:sticky [&_td:last-child]:right-0 [&_td:last-child]:z-10 [&_td:last-child]:bg-white [&_td:last-child]:shadow-[-6px_0_8px_-6px_rgba(17,26,66,0.1)] [&_tr:hover_td:last-child]:bg-surface-muted",
            )}
          >
            {children}
          </tbody>
        </table>
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-px right-px w-6 bg-gradient-to-l from-white to-transparent md:hidden"
      />
      <p className="mt-1 text-xs text-muted-foreground md:hidden">Swipe sideways — actions stay pinned on the right.</p>
    </div>
  );
}
