"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DirectoryList, DirectoryListItem, DirectoryTrailing } from "@/components/cards/directory-list";
import { cn } from "@/lib/utils";
import type { AdminHealthChip, AdminQueueItem } from "@/lib/admin/overview";

const QUICK_PUBLISH = [
  { href: "/admin/people?create=1#admin-create", label: "Person" },
  { href: "/admin/organisations?create=1#admin-create", label: "Brand" },
  { href: "/admin/projects?create=1#admin-create", label: "Project" },
  { href: "/admin/opportunities?create=job#admin-create", label: "Job / gig" },
  { href: "/admin/moderation?create=1#admin-create", label: "Post" },
  { href: "/admin/verifications?create=1#admin-create", label: "Verification" },
] as const;

export function AdminHealthStrip({ chips }: Readonly<{ chips: AdminHealthChip[] }>) {
  return (
    <section className="mb-5" aria-label="Platform health">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {chips.map((chip) => (
          <Link
            key={chip.id}
            href={chip.href}
            className={cn(
              "rounded-2xl border px-4 py-3.5 shadow-[var(--shadow-xs)] transition-[transform,box-shadow] hover:-translate-y-px hover:shadow-[var(--shadow-md)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              chip.ok ? "border-border bg-white" : "border-warning/35 bg-warning/10",
            )}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{chip.label}</p>
            <p className={cn("mt-1.5 font-display text-xl font-medium tracking-[-0.03em] tabular-nums", !chip.ok && "text-amber-950")}>
              {chip.value}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function AdminNextSteps({ queues }: Readonly<{ queues: AdminQueueItem[] }>) {
  return (
    <section className="mb-6" aria-labelledby="admin-next-steps">
      <div className="mb-2.5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="admin-next-steps" className="text-base font-semibold tracking-tight text-foreground">
            Command center
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Queues needing action — one click into each queue.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PUBLISH.map((item) => (
            <Button key={item.href} asChild size="sm" variant="outline" className="h-8 border-ops-accent/25 px-2.5 text-xs text-ops-link hover:bg-ops-accent/5">
              <Link href={item.href}>
                <Plus className="mr-1 size-3" aria-hidden />
                {item.label}
              </Link>
            </Button>
          ))}
        </div>
      </div>
      {queues.length === 0 ? (
        <div className="rounded-md border border-success/30 bg-success/5 px-3.5 py-3">
          <p className="text-sm font-semibold">All queues clear</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            No pending verifications, journals, reports, empty directories or media gaps. Publish with the buttons above.
          </p>
        </div>
      ) : (
        <DirectoryList>
          {queues.map((item) => (
            <DirectoryListItem key={item.id}>
              <Link
                href={item.href}
                className={cn(
                  "flex min-h-[3.5rem] items-center gap-3 px-3 py-2.5 hover:bg-surface-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-3.5",
                  item.tone === "urgent" && "bg-warning/5",
                  item.tone === "watch" && "bg-secondary/40",
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{item.label}</p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{item.body}</p>
                  <p className="mt-0.5 text-[11px] font-medium text-ops-link">{item.cta}</p>
                </div>
                <DirectoryTrailing showChevron>
                  {item.count > 0 ? (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-ops-accent px-1.5 text-[11px] font-semibold tabular-nums text-ops-rail-fg">
                      {item.count}
                    </span>
                  ) : null}
                </DirectoryTrailing>
              </Link>
            </DirectoryListItem>
          ))}
        </DirectoryList>
      )}
    </section>
  );
}

/** Collapsible create form — closed by default when the directory already has rows. */
export function AdminCreatePanel({
  title,
  description,
  defaultOpen = true,
  children,
}: Readonly<{
  title: string;
  description: string;
  defaultOpen?: boolean;
  children: ReactNode;
}>) {
  const [open, setOpen] = useState(defaultOpen);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!defaultOpen) return;
    setOpen(true);
    const panel = panelRef.current;
    if (panel) {
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
      const firstField = panel.querySelector<HTMLElement>("input, select, textarea, button[type='submit']");
      firstField?.focus({ preventScroll: true });
    }
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("create")) return;
    url.searchParams.delete("create");
    const next = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState({}, "", next);
  }, [defaultOpen]);

  return (
    <div
      ref={panelRef}
      id="admin-create"
      className="mb-6 scroll-mt-20 overflow-hidden rounded-lg border border-brand/15 bg-white"
    >
      <button
        type="button"
        className="flex w-full items-start justify-between gap-3 p-4 text-left hover:bg-surface-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:p-5"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <div>
          <p className="text-sm font-semibold">{title}</p>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
        <ChevronDown className={cn("mt-0.5 size-5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open ? <div className="border-t border-border px-4 pb-4 pt-4 sm:px-5 sm:pb-5">{children}</div> : null}
    </div>
  );
}

export function AdminMoreFields({
  label = "More fields (optional)",
  children,
}: Readonly<{ label?: string; children: ReactNode }>) {
  const [open, setOpen] = useState(false);
  return (
    <div className="md:col-span-2">
      <button
        type="button"
        className="text-sm font-medium text-ops-link hover:underline"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "Hide optional fields" : label}
      </button>
      {open ? <div className="mt-3 grid gap-2 md:grid-cols-2">{children}</div> : null}
    </div>
  );
}

export function AdminStatusTabs({
  items,
}: Readonly<{
  items: ReadonlyArray<{ href: string; label: string; active: boolean; count?: number }>;
}>) {
  return (
    <nav aria-label="Filter by status" className="mb-4 flex flex-wrap gap-2">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={cn(
            "rounded-md border px-2.5 py-1 text-xs transition-colors sm:text-sm",
            item.active
              ? "border-ops-accent bg-ops-accent font-medium text-ops-rail-fg"
              : "border-border bg-surface text-muted-foreground hover:border-brand/30 hover:text-foreground",
          )}
        >
          {item.label}
          {item.count !== undefined && item.count > 0 ? (
            <span className={cn("ml-1.5 tabular-nums", item.active ? "text-ops-rail-fg/90" : "text-foreground")}>
              ({item.count})
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

export function AdminEnvRow({
  label,
  ok,
  detail,
}: Readonly<{ label: string; ok: boolean; detail?: string }>) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-1">
      <span className="text-sm">{label}</span>
      <span className="flex items-center gap-2 text-sm">
        {detail ? <span className="text-muted-foreground">{detail}</span> : null}
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-xs font-medium",
            ok ? "bg-success/15 text-success" : "bg-warning/15 text-amber-900",
          )}
        >
          {ok ? "Ready" : "Needs setup"}
        </span>
      </span>
    </li>
  );
}

export function AdminVolumeToggle({ children }: Readonly<{ children: ReactNode }>) {
  const [open, setOpen] = useState(true);
  return (
    <section className="mt-6" aria-labelledby="admin-volume">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 rounded-md border border-border bg-white px-3.5 py-2.5 text-left text-sm font-semibold hover:bg-surface-muted/50"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span id="admin-volume">Platform volume</span>
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open ? <div className="mt-2.5">{children}</div> : null}
    </section>
  );
}
