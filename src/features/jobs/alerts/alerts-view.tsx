"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { BellOff, BellRing, ChevronDown, MoreHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AlertForm, useSaveAlert, type AlertFormSuggestions } from "@/features/jobs/alerts/alert-sheet";
import { createOpeningAlert, deleteOpeningAlert, setOpeningAlertPaused } from "@/lib/actions/opening-alerts";
import { MAX_OPENING_ALERTS, type OpeningAlertDraft } from "@/lib/domain/opening-alerts";
import { cn } from "@/lib/utils";

/** One saved alert as the page shows it. Dates are already words, worked out on the server. */
export type AlertCardData = {
  id: string;
  draft: OpeningAlertDraft;
  paused: boolean;
  label: string;
  /** "Gigs · Created 3 Dec · Last match 2 days ago" */
  meta: string;
  /** Open listings this alert covers today, already rendered; null when none. */
  openNow: ReactNode | null;
  openNowCount: number;
};

const CARD = "surface-card p-4 sm:p-5";

function PauseSwitch({ alert, onToggle, busy }: Readonly<{ alert: AlertCardData; onToggle: () => void; busy: boolean }>) {
  const on = !alert.paused;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`Notifications for ${alert.label}`}
      disabled={busy}
      onClick={onToggle}
      className="relative inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        aria-hidden
        className={cn(
          "relative h-6 w-11 rounded-full transition-colors duration-200 motion-reduce:transition-none",
          on ? "bg-brand" : "bg-border-strong",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-sm transition-transform duration-200 motion-reduce:transition-none",
            on && "translate-x-5",
          )}
        />
      </span>
    </button>
  );
}

function AlertCard({ alert }: Readonly<{ alert: AlertCardData }>) {
  const router = useRouter();
  const [paused, setPaused] = useState(alert.paused);
  const [busy, startTransition] = useTransition();
  const [showOpen, setShowOpen] = useState(false);
  const shown: AlertCardData = { ...alert, paused };

  function toggle() {
    const next = !paused;
    setPaused(next);
    startTransition(async () => {
      const result = await setOpeningAlertPaused(alert.id, next);
      if (!result.ok) {
        setPaused(!next);
        toast.error(result.error);
        return;
      }
      toast.success(next ? `Paused “${alert.label}”. Saved for later.` : `“${alert.label}” is on again.`);
      router.refresh();
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteOpeningAlert(alert.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      router.refresh();
      toast.success(`Deleted “${alert.label}”.`, {
        action: {
          label: "Undo",
          onClick: () => {
            void (async () => {
              const restored = await createOpeningAlert(alert.draft);
              if (!restored.ok) {
                toast.error(restored.error);
                return;
              }
              if (paused && restored.id) await setOpeningAlertPaused(restored.id, true);
              router.refresh();
            })();
          },
        },
      });
    });
  }

  return (
    <li className={cn(CARD, "list-none")}>
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className={cn(
            "mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl border border-border",
            paused ? "bg-surface-muted text-muted-foreground" : "bg-[color-mix(in_srgb,var(--brand)_7%,white)] text-brand",
          )}
        >
          {paused ? <BellOff className="size-4" /> : <BellRing className="size-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="type-card break-words text-foreground">{alert.label}</h3>
          <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">
            {shown.paused ? <span className="font-medium text-warning">Paused · </span> : null}
            {alert.meta}
          </p>
        </div>
        <PauseSwitch alert={shown} onToggle={toggle} busy={busy} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11 rounded-full sm:size-9"
              aria-label={`More for ${alert.label}`}
              disabled={busy}
            >
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={remove} className="min-h-11 text-destructive sm:min-h-9">
              <Trash2 aria-hidden />
              Delete alert
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {alert.openNow ? (
        <div className="mt-3 border-t border-border pt-2">
          <button
            type="button"
            aria-expanded={showOpen}
            onClick={() => setShowOpen((value) => !value)}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand focus-visible:underline focus-visible:outline-none sm:min-h-9"
          >
            <ChevronDown
              aria-hidden
              className={cn("size-4 transition-transform duration-150 motion-reduce:transition-none", showOpen && "rotate-180")}
            />
            Open now: {alert.openNowCount === 1 ? "1 listing" : `${alert.openNowCount} listings`}
          </button>
          {showOpen ? <div className="mt-2">{alert.openNow}</div> : null}
        </div>
      ) : null}
    </li>
  );
}

/** "Your alerts": each with its pause switch, a delete with Undo, and what it covers today. */
export function OpeningAlertList({ alerts }: Readonly<{ alerts: AlertCardData[] }>) {
  return (
    <ul className="flex flex-col gap-3" aria-label="Your alerts">
      {alerts.map((alert) => (
        <AlertCard key={alert.id} alert={alert} />
      ))}
    </ul>
  );
}

/** The "New alert" card. At the limit it says why it cannot add another. */
export function NewAlertCard({
  initial,
  suggestions,
  count,
}: Readonly<{ initial: OpeningAlertDraft; suggestions: AlertFormSuggestions; count: number }>) {
  const [formKey, setFormKey] = useState(0);
  const save = useSaveAlert(() => setFormKey((key) => key + 1));
  const full = count >= MAX_OPENING_ALERTS;
  return (
    <section aria-labelledby="new-alert-heading" className={CARD}>
      <h2 id="new-alert-heading" className="type-card text-foreground">
        New alert
      </h2>
      <p className="mt-1 text-[13px] leading-5 text-text-secondary">
        {full
          ? "You have 5 alerts. Delete one to add another."
          : "Name the work and the place. Both are optional, but you need one."}
      </p>
      <div className="mt-4">
        <AlertForm key={formKey} initial={initial} suggestions={suggestions} onSave={save} disabled={full} compact />
      </div>
    </section>
  );
}

/** Empty state: what to do first, with the member's own trades as one-tap starts. */
export function NoAlertsYet({ starts }: Readonly<{ starts: { label: string; draft: OpeningAlertDraft }[] }>) {
  const save = useSaveAlert();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <section className={cn(CARD, "border-dashed")} aria-labelledby="no-alerts-heading">
      <h2 id="no-alerts-heading" className="type-card text-foreground">
        No alerts yet
      </h2>
      <p className="mt-1 max-w-xl text-[13px] leading-5 text-text-secondary">
        Save the work you want and where. When a new job or gig names it, it lands in your notifications.
      </p>
      {starts.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {starts.map((start) => (
            <Button
              key={start.label}
              type="button"
              variant="soft"
              size="touch"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  setError(await save(start.draft));
                })
              }
            >
              <BellRing aria-hidden />
              {start.label}
            </Button>
          ))}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  );
}
