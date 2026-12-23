"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { PersonCard, publicCardFacts } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem, DirectoryMeta } from "@/components/cards/directory-list";
import { DemoBadge } from "@/components/identity/demo-badge";
import { InitialsAvatar } from "@/components/identity/visuals";
import { Button } from "@/components/ui/button";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { acceptConnection, declineConnection } from "@/lib/actions/network";
import { decideConnections } from "@/features/network/bulk-connection-actions";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";
import type { PendingConnection } from "@/lib/types/identity";

export function PendingConnections({ items }: { items: PendingConnection[] }) {
  const bulkOn = useFeature("messaging-network-bulk-requests");
  return bulkOn ? <BulkPendingConnections items={items} /> : <LegacyPendingConnections items={items} />;
}

type Decision = "accept" | "decline";

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * Feature: messaging-network-bulk-requests
 * Incoming requests with Accept / Decline per row, plus select-several and act
 * once. Rows leave the list as each decision lands; failures stay put.
 */
function BulkPendingConnections({ items }: { items: PendingConnection[] }) {
  const reduceMotion = useReducedMotion();
  const [pending, start] = useTransition();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [handled, setHandled] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [errors, setErrors] = useState<string[]>([]);
  const root = useRef<HTMLDivElement>(null);
  // Where keyboard focus should land once the decided rows have left the list.
  const focusAfter = useRef<{ rowId: string | null } | null>(null);

  const open = useMemo(() => items.filter((item) => !handled.has(item.id)), [items, handled]);
  const openIds = useMemo(() => new Set(open.map((item) => item.id)), [open]);
  const chosen = [...selected].filter((id) => openIds.has(id));
  const allChosen = open.length > 0 && chosen.length === open.length;
  const someChosen = chosen.length > 0 && !allChosen;
  const showBulk = items.length >= 2;

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function decide(ids: string[], decision: Decision, fromRow: string | null = null) {
    if (ids.length === 0) return;
    setBusy((prev) => new Set([...prev, ...ids]));
    start(async () => {
      // One round trip and one revalidation for the whole selection.
      const result = await decideConnections(ids, decision);
      const done = result.ok ? ids.filter((id) => result.done.includes(id)) : [];
      const failed = ids
        .filter((id) => !done.includes(id))
        .map((id) => {
          const name = items.find((item) => item.id === id)?.profile.fullName ?? "A request";
          return `${name}: ${result.ok ? "That request is no longer pending." : result.error}`;
        });
      // A row that was acted on directly hands focus to its neighbour; bulk actions return to the toolbar.
      let rowId: string | null = null;
      if (fromRow) {
        const remaining = open.filter((item) => item.id === fromRow || !done.includes(item.id));
        const at = remaining.findIndex((item) => item.id === fromRow);
        rowId = done.includes(fromRow) ? (remaining[at + 1] ?? remaining[at - 1])?.id ?? null : fromRow;
      }
      focusAfter.current = { rowId };
      setHandled((prev) => new Set([...prev, ...done]));
      setSelected((prev) => new Set([...prev].filter((id) => !done.includes(id))));
      setBusy((prev) => new Set([...prev].filter((id) => !ids.includes(id))));
      setErrors(failed);
      if (done.length > 0) {
        const verb = decision === "accept" ? "Accepted" : "Declined";
        toast.success(`${verb} ${plural(done.length, "request")}`, {
          description: decision === "accept" ? "They now appear in your connections." : undefined,
        });
      }
      if (failed.length > 0) toast.error(`${plural(failed.length, "request")} could not be updated`);
    });
  }

  // Decided rows unmount, which would drop focus to the page body. Move it to the
  // next request (or the toolbar / the caught-up note) once the controls are enabled again.
  useEffect(() => {
    if (pending || !focusAfter.current) return;
    const { rowId } = focusAfter.current;
    focusAfter.current = null;
    const el = root.current;
    if (!el) return;
    const current = document.activeElement;
    // Leave focus alone when the person has already moved on to another part of the page.
    if (current && current !== document.body && !el.contains(current)) return;
    const rowTarget = rowId
      ? [...el.querySelectorAll<HTMLElement>("[data-request-row]")]
          .find((row) => row.dataset.requestRow === rowId)
          ?.querySelector<HTMLElement>("[data-request-primary]")
      : null;
    const target =
      rowTarget ??
      el.querySelector<HTMLElement>("[data-request-select-all]") ??
      el.querySelector<HTMLElement>("[data-request-primary]") ??
      el;
    target.focus({ preventScroll: target === el });
  }, [pending, handled]);

  if (open.length === 0) {
    return (
      <div
        ref={root}
        tabIndex={-1}
        className="rounded-2xl border border-border bg-white/95 px-4 py-5 shadow-[var(--shadow-xs)] outline-none focus-visible:ring-2 focus-visible:ring-ring"
        role="status"
      >
        <p className="type-card text-foreground">All caught up</p>
        <p className="mt-1.5 text-sm leading-6 text-text-secondary">Every request here has a decision.</p>
      </div>
    );
  }

  return (
    <div ref={root} tabIndex={-1} className="space-y-3 outline-none">
      <div className="overflow-hidden rounded-2xl border border-border bg-white/95 shadow-[var(--shadow-card)]">
        {showBulk ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-surface-muted/60 px-2 py-1.5 sm:px-3">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-1.5 text-sm font-medium text-foreground">
              <input
                type="checkbox"
                className="size-[18px] cursor-pointer accent-[var(--brand)]"
                checked={allChosen}
                data-request-select-all
                ref={(el) => {
                  if (el) el.indeterminate = someChosen;
                }}
                onChange={() => setSelected(allChosen ? new Set() : new Set(open.map((item) => item.id)))}
                disabled={pending}
              />
              {chosen.length > 0 ? `${chosen.length} selected` : `Select all ${open.length}`}
            </label>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                className="h-11 sm:h-9"
                disabled={pending || chosen.length === 0}
                aria-busy={pending}
                onClick={() => decide(chosen, "accept")}
              >
                <Check aria-hidden />
                Accept{chosen.length > 0 ? ` ${chosen.length}` : ""}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-11 sm:h-9"
                disabled={pending || chosen.length === 0}
                onClick={() => decide(chosen, "decline")}
              >
                Decline{chosen.length > 0 ? ` ${chosen.length}` : ""}
              </Button>
            </div>
          </div>
        ) : null}
        <ul className="divide-y divide-border/70" aria-label="Incoming connection requests">
          <AnimatePresence initial={false}>
            {open.map((item) => {
              const p = item.profile;
              const facts = publicCardFacts(p);
              const isBusy = busy.has(item.id);
              const isChosen = selected.has(item.id);
              return (
                <motion.li
                  key={item.id}
                  data-request-row={item.id}
                  layout={reduceMotion ? false : "position"}
                  exit={
                    reduceMotion
                      ? { opacity: 0, transition: { duration: 0 } }
                      : { opacity: 0, height: 0, transition: { duration: 0.18, ease: "easeOut" } }
                  }
                  className={cn("min-w-0 overflow-hidden transition-colors motion-reduce:transition-none", isChosen && "bg-brand/[0.045]")}
                >
                  <div className="flex flex-col gap-2.5 px-2 py-2.5 sm:flex-row sm:items-center sm:gap-3 sm:px-3">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5">
                      {showBulk ? (
                        <label className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md">
                          <input
                            type="checkbox"
                            className="size-[18px] cursor-pointer accent-[var(--brand)]"
                            checked={isChosen}
                            onChange={() => toggle(item.id)}
                            disabled={pending}
                            aria-label={`Select request from ${p.fullName}`}
                          />
                        </label>
                      ) : null}
                      <InitialsAvatar initials={initialsFromName(p.fullName)} hue={hueFromId(p.id)} size={44} src={p.avatarPath} />
                      <div className="min-w-0 flex-1 pl-1">
                        <Link
                          href={personPublicHref(p.handle, p.occupationMode)}
                          className="block truncate rounded-sm text-[15px] font-semibold leading-snug tracking-[-0.015em] text-foreground hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {p.fullName}
                        </Link>
                        <p className="line-clamp-1 text-sm text-text-secondary">{p.headline ?? "Professional"}</p>
                        <DirectoryMeta items={[facts.city, facts.trade]} />
                        {/* The same Demo label the person carries on every other row. */}
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden">
                          <DemoBadge id={p.id} />
                        </div>
                      </div>
                    </div>
                    <div className={cn("grid shrink-0 grid-cols-2 gap-2 sm:flex", showBulk && "max-sm:pl-[2.75rem]")}>
                      <Button
                        size="sm"
                        className="h-11 sm:h-9"
                        disabled={pending}
                        aria-busy={isBusy}
                        data-request-primary
                        aria-label={`Accept connection request from ${p.fullName}`}
                        onClick={() => decide([item.id], "accept", item.id)}
                      >
                        <Check aria-hidden />
                        Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-11 sm:h-9"
                        disabled={pending}
                        aria-label={`Decline connection request from ${p.fullName}`}
                        onClick={() => decide([item.id], "decline", item.id)}
                      >
                        <X aria-hidden />
                        Decline
                      </Button>
                    </div>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      </div>
      {errors.length > 0 ? (
        <ul className="space-y-1 text-sm text-destructive" role="alert">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Original per-row list, used while messaging-network-bulk-requests is switched off. */
function LegacyPendingConnections({ items }: { items: PendingConnection[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <DirectoryList>
        {items.map((item) => (
          <DirectoryListItem key={item.id}>
            <div className="min-w-0">
              {/* An incoming request: Accept and Decline sit below, so the row itself carries no action. */}
              <PersonCard profile={item.profile} trailing={null} />
              <div className="flex gap-2 border-t border-border/70 px-3.5 py-2.5 sm:px-4">
                <Button
                  size="sm"
                  className="h-11 flex-1 sm:h-9 sm:flex-none"
                  disabled={pending}
                  aria-label={`Accept connection request from ${item.profile.fullName}`}
                  onClick={() =>
                    start(async () => {
                      const result = await acceptConnection(item.id);
                      if (!result.ok) setError(result.error);
                      else router.refresh();
                    })
                  }
                >
                  Accept
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-11 flex-1 sm:h-9 sm:flex-none"
                  disabled={pending}
                  aria-label={`Decline connection request from ${item.profile.fullName}`}
                  onClick={() =>
                    start(async () => {
                      const result = await declineConnection(item.id);
                      if (!result.ok) setError(result.error);
                      else router.refresh();
                    })
                  }
                >
                  Decline
                </Button>
              </div>
            </div>
          </DirectoryListItem>
        ))}
      </DirectoryList>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
