"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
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
            Needs action
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">One click into each queue.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PUBLISH.map((item) => (
            <Button key={item.href} asChild size="sm" variant="outline" className="h-11 border-ops-accent/25 px-2.5 text-xs text-ops-link hover:bg-ops-accent/5 sm:h-8">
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
  // Each time the panel is asked to open: by the page itself, or by a "create" link. The effect
  // below removes ?create once it is handled, so following such a link again counts as a new request.
  const [openRequests, setOpenRequests] = useState(defaultOpen ? 1 : 0);
  // A page with two panels (jobs and gigs) says which one is meant through `defaultOpen`.
  const requested = useSearchParams().has("create") && defaultOpen;
  const [lastRequested, setLastRequested] = useState(requested);
  if (lastRequested !== requested) {
    setLastRequested(requested);
    if (requested) {
      setOpen(true);
      setOpenRequests((count) => count + 1);
    }
  }
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (openRequests === 0) return;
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
  }, [openRequests]);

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

/**
 * Optional fields of a create form, collapsed by default. Collapsing only hides them: they stay
 * mounted, so what was typed there is kept and still submitted. A hidden field that fails the
 * browser's own checks (a handle pattern, a minimum) could not be focused or explained, so the
 * panel opens itself before the browser reports it.
 */
export function AdminMoreFields({
  label = "More fields (optional)",
  children,
}: Readonly<{ label?: string; children: ReactNode }>) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    // "invalid" does not bubble, so listen in the capture phase. flushSync un-hides the panel
    // before the browser looks for a focusable field to show its message on.
    const reveal = () => {
      if (panel.hidden) flushSync(() => setOpen(true));
    };
    panel.addEventListener("invalid", reveal, true);
    return () => panel.removeEventListener("invalid", reveal, true);
  }, []);

  return (
    <div className="md:col-span-2">
      <button
        type="button"
        className="inline-flex min-h-11 items-center text-sm font-medium text-ops-link hover:underline sm:min-h-0"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "Hide optional fields" : label}
      </button>
      <div ref={panelRef} id={panelId} hidden={!open} className="mt-3 grid gap-2 md:grid-cols-2">
        {children}
      </div>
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
            "inline-flex min-h-11 items-center rounded-md border px-2.5 py-1 text-xs transition-colors sm:min-h-0 sm:text-sm",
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
  statusLabel,
  href,
  linkLabel = "Change",
}: Readonly<{
  label: string;
  ok: boolean;
  detail?: string;
  /** Replaces the "Ready" / "Needs setup" pill text, e.g. "On" / "Paused" for a switch. The colour still follows `ok`. */
  statusLabel?: string;
  /** Where this is changed, linked under the row. */
  href?: string;
  linkLabel?: string;
}>) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-1">
      <span className="text-sm">{label}</span>
      {/* ml-auto keeps the value and its pill on the right edge, also when a phone wraps the value below the label. */}
      <span className="ml-auto flex min-w-0 items-center justify-end gap-2 text-sm">
        {detail ? <span className="min-w-0 text-muted-foreground [overflow-wrap:anywhere]">{detail}</span> : null}
        <span
          className={cn(
            "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
            ok ? "bg-success/15 text-success" : "bg-warning/15 text-amber-900",
          )}
        >
          {statusLabel ?? (ok ? "Ready" : "Needs setup")}
        </span>
      </span>
      {href ? (
        <span className="basis-full">
          <Link href={href} className="inline-flex min-h-11 items-center text-sm font-medium text-ops-link hover:underline sm:min-h-0">
            {linkLabel}
          </Link>
        </span>
      ) : null}
    </li>
  );
}

export function AdminVolumeToggle({ children }: Readonly<{ children: ReactNode }>) {
  const [open, setOpen] = useState(true);
  return (
    <section className="mt-6" aria-labelledby="admin-volume">
      <button
        type="button"
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md border border-border bg-white px-3.5 py-2.5 text-left text-sm font-semibold hover:bg-surface-muted/50"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span id="admin-volume">Platform volume</span>
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open ? (
        // The tile grids come from the page. On phones they sit two to a row instead of one, so ten
        // counts are not a long scroll; an odd last tile takes the whole row, and tiles in a row share one height.
        <div className="mt-2.5 max-sm:[&>.grid]:grid-cols-2 max-sm:[&>.grid>*:last-child:nth-child(odd)]:col-span-2 [&>.grid>a>div]:h-full">
          {children}
        </div>
      ) : null}
    </section>
  );
}
