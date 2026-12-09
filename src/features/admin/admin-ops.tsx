"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DirectoryList, DirectoryListItem, DirectoryTrailing } from "@/components/cards/directory-list";
import { cn } from "@/lib/utils";
import type { AdminQueueItem } from "@/lib/admin/overview";

const QUICK_PUBLISH = [
  { href: "/admin/people?create=1", label: "Add person" },
  { href: "/admin/organisations?create=1", label: "Add organisation" },
  { href: "/admin/projects?create=1", label: "Add project" },
  { href: "/admin/opportunities?create=job", label: "Post job or gig" },
  { href: "/admin/moderation?create=1", label: "Publish post" },
] as const;

export function AdminNextSteps({ queues }: Readonly<{ queues: AdminQueueItem[] }>) {
  return (
    <section className="mb-8" aria-labelledby="admin-next-steps">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="admin-next-steps" className="text-lg font-semibold text-foreground">
            Do this next
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Queues and one-click paths — start here every visit.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {QUICK_PUBLISH.map((item) => (
            <Button key={item.href} asChild size="sm" variant="outline" className="border-brand/25 text-brand hover:bg-brand/5">
              <Link href={item.href}>
                <Plus className="mr-1 size-3.5" aria-hidden />
                {item.label}
              </Link>
            </Button>
          ))}
        </div>
      </div>
      {queues.length === 0 ? (
        <div className="rounded-lg border border-success/30 bg-success/5 p-4 sm:p-5">
          <p className="text-sm font-semibold">All queues clear</p>
          <p className="mt-1 text-sm text-muted-foreground">
            No pending verifications, journals, or reports. Use the buttons above to publish new live records.
          </p>
        </div>
      ) : (
        <DirectoryList>
          {queues.map((item) => (
            <DirectoryListItem key={item.id}>
              <Link
                href={item.href}
                className={cn(
                  "flex min-h-[4.25rem] items-center gap-3 px-3.5 py-3 hover:bg-surface-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-4 sm:py-3.5",
                  item.tone === "urgent" && "bg-warning/5",
                  item.tone === "watch" && "bg-secondary/40",
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="type-card truncate">{item.label}</p>
                  <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">{item.body}</p>
                  <p className="mt-0.5 text-xs font-medium text-brand">{item.cta}</p>
                </div>
                <DirectoryTrailing showChevron>
                  {item.count > 0 ? (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-brand px-1.5 text-[11px] font-semibold tabular-nums text-white">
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
        className="text-sm font-medium text-[#2437d4] hover:underline"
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
            "rounded-full border px-3 py-1 text-sm transition-colors",
            item.active
              ? "border-[#2437d4] bg-[#2437d4] font-medium text-white"
              : "border-border bg-white text-muted-foreground hover:border-brand/30 hover:text-foreground",
          )}
        >
          {item.label}
          {item.count !== undefined && item.count > 0 ? (
            <span className={cn("ml-1.5 tabular-nums", item.active ? "text-white/90" : "text-foreground")}>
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
  const [open, setOpen] = useState(false);
  return (
    <section className="mt-8" aria-labelledby="admin-volume">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-white px-4 py-3 text-left text-sm font-semibold hover:bg-surface-muted/50"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span id="admin-volume">Platform volume</span>
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open ? <div className="mt-3">{children}</div> : null}
    </section>
  );
}
