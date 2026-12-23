import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { NetworkNavGroup, NetworkNavItem } from "@/features/network/network-hub-model";
import { cn } from "@/lib/utils";

/*
 * Presentational pieces of the /network hub (feature: messaging-network-hub).
 * Plain components: no data access and no client state.
 */

/** App-style page head: one compact title and one action, no eyebrow. */
export function HubHeader() {
  return (
    <header className="mb-4 flex items-center justify-between gap-3 border-b border-border pb-3.5 sm:mb-6 sm:items-end sm:pb-5">
      <div className="min-w-0">
        <h1 className="type-display text-[1.625rem] text-foreground sm:text-[2rem]">My network</h1>
        <p className="mt-1 hidden text-sm leading-6 text-text-secondary sm:block">
          Requests, connections and the people you know through work.
        </p>
      </div>
      <Button asChild variant="outline" size="touch" className="shrink-0 bg-white">
        <Link href="/people">
          <Search aria-hidden />
          Find people
        </Link>
      </Button>
    </header>
  );
}

/** A number beside a label. Brand-filled when something is waiting for the member. */
export function CountPill({ count, attention = false, className }: Readonly<{ count: number; attention?: boolean; className?: string }>) {
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold leading-none tabular-nums",
        attention ? "bg-brand text-primary-foreground" : "bg-surface-muted text-text-secondary",
        className,
      )}
    >
      {count.toLocaleString("en-IN")}
    </span>
  );
}

export function SeeAllLink({ href, children }: Readonly<{ href: string; children: ReactNode }>) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-md text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8"
    >
      {children}
      <ChevronRight className="size-4" aria-hidden />
    </Link>
  );
}

/** A section of the overview: heading, optional count, one quiet line, and a trailing link. */
export function HubSection({
  id,
  title,
  count,
  attention = false,
  description,
  action,
  children,
}: Readonly<{
  id: string;
  title: string;
  count?: number | null;
  attention?: boolean;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}>) {
  return (
    <section aria-labelledby={id} className="min-w-0">
      <div className="mb-2.5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id={id} className="type-section flex items-center gap-2 text-foreground">
            <span className="min-w-0 truncate">{title}</span>
            {typeof count === "number" && count > 0 ? <CountPill count={count} attention={attention} /> : null}
          </h2>
          {description ? <p className="type-meta mt-0.5">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A failed read: says so quietly, offers a reload, and never pretends the list is empty. */
export function QuietNotice({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <p className="rounded-xl border border-border bg-white px-3.5 py-3 text-sm leading-6 text-text-secondary" role="status">
      {children}{" "}
      {/* Plain anchor on purpose: a full reload skips a router cache that may hold the failed render. */}
      <a href="" className="font-medium text-brand underline-offset-4 hover:underline">
        Try again
      </a>
    </p>
  );
}

/** Heading of a full list. Visible on desktop; on phones the select already names the list. */
export function ListTitle({ title, meta }: Readonly<{ title: string; meta?: string | null }>) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3 max-lg:sr-only">
      <h2 className="type-section text-foreground">{title}</h2>
      {meta ? <p className="type-meta shrink-0">{meta}</p> : null}
    </div>
  );
}

/** Desktop rail: every list with its real count, the open one marked. */
export function RailNav({ groups }: Readonly<{ groups: NetworkNavGroup[] }>) {
  return (
    <nav aria-label="Network lists" className="hidden rounded-xl border border-border bg-white p-1.5 shadow-[var(--shadow-card)] lg:block">
      {groups.map((group, index) => (
        <div key={group.id} className={cn(index > 0 && "mt-1 border-t border-border/70 pt-1")}>
          {group.label ? <p className="type-micro px-2.5 pb-1 pt-2">{group.label}</p> : null}
          <ul>
            {group.items.map((item) => (
              <li key={item.section}>
                <Link
                  href={item.href}
                  aria-current={item.current ? "page" : undefined}
                  className={cn(
                    "flex h-9 items-center justify-between gap-3 rounded-lg px-2.5 text-sm transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                    item.current
                      ? "bg-[color-mix(in_srgb,var(--brand)_7%,white)] font-semibold text-foreground"
                      : "text-text-secondary hover:bg-[color-mix(in_srgb,var(--foreground)_4%,white)] hover:text-foreground",
                  )}
                >
                  <span className="min-w-0 truncate">{item.label}</span>
                  {item.count !== null ? <CountPill count={item.count} attention={item.attention} /> : null}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Phone and tablet overview: four tiles that open the full lists. A count that failed to load is left out. */
export function CountStrip({ items }: Readonly<{ items: NetworkNavItem[] }>) {
  if (items.length === 0) return null;
  return (
    <nav aria-label="Your network" className="lg:hidden">
      <ul
        className="grid divide-x divide-border overflow-hidden rounded-xl border border-border bg-white shadow-[var(--shadow-card)]"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => (
          <li key={item.section} className="min-w-0">
            <Link
              href={item.href}
              className="flex h-full min-h-[3.75rem] flex-col items-center justify-center px-1.5 py-2 text-center transition-colors duration-150 active:bg-[color-mix(in_srgb,var(--foreground)_4%,white)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              {item.count !== null ? (
                <span className="font-display text-[1.375rem] font-medium leading-none tracking-[-0.02em] text-foreground tabular-nums">
                  {item.count.toLocaleString("en-IN")}
                </span>
              ) : null}
              <span className="mt-1 max-w-full truncate text-[11px] font-medium leading-4 text-text-secondary min-[380px]:text-xs">
                {item.label}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
