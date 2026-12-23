"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { Bell, BellRing, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fieldBase, Input } from "@/components/ui/input";
import { createOpeningAlert } from "@/lib/actions/opening-alerts";
import {
  ALERT_EMPLOYMENT_TYPES,
  ALERT_KEYWORD_MAX,
  ALERT_PLACE_MAX,
  OPENING_ALERTS_PATH,
  parseOpeningAlertInput,
  type OpeningAlertDraft,
  type OpeningAlertKind,
} from "@/lib/domain/opening-alerts";
import { employmentTypeLabel } from "@/lib/domain/opening-filters";
import type { EmploymentType } from "@/lib/types/identity";
import { cn } from "@/lib/utils";

/** Words and places from the member's passport, offered as one-tap chips. */
export type AlertFormSuggestions = { work: string[]; places: string[] };

export const SAVED_TOAST = "Alert saved. New matches will reach your notifications.";

const KIND_OPTIONS: ReadonlyArray<{ value: OpeningAlertKind; label: string }> = [
  { value: "gig", label: "Gigs" },
  { value: "job", label: "Jobs" },
  { value: "any", label: "Both" },
];

const CHIP =
  "inline-flex h-11 max-w-full items-center rounded-full border border-border bg-white px-3.5 text-[13px] font-medium text-text-secondary transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:h-8 sm:px-3 aria-pressed:border-brand/40 aria-pressed:bg-[color-mix(in_srgb,var(--brand)_8%,white)] aria-pressed:text-brand";

const FIELD_LABEL = "text-sm font-medium text-foreground";

function Chips({
  label,
  values,
  current,
  onPick,
}: Readonly<{ label: string; values: string[]; current: string; onPick: (value: string) => void }>) {
  if (values.length === 0) return null;
  return (
    <div className="mt-2">
      <p className="sr-only">{label}</p>
      <ul className="flex flex-wrap gap-1.5">
        {values.map((value) => (
          <li key={value} className="max-w-full">
            <button
              type="button"
              className={CHIP}
              aria-pressed={current.trim().toLowerCase() === value.toLowerCase()}
              onClick={() => onPick(value)}
            >
              <span className="truncate">{value}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The alert fields: what work, where, gigs or jobs, and a job type for jobs.
 * Checked here with the same rules the server uses, then saved by `onSave`,
 * which returns an error to show or null.
 */
export function AlertForm({
  initial,
  suggestions,
  submitLabel = "Create alert",
  onSave,
  onCancel,
  disabled = false,
  compact = false,
}: Readonly<{
  initial: OpeningAlertDraft;
  suggestions: AlertFormSuggestions;
  submitLabel?: string;
  onSave: (draft: OpeningAlertDraft) => Promise<string | null>;
  onCancel?: () => void;
  disabled?: boolean;
  /** Inside a side card: the buttons stretch instead of sitting right. */
  compact?: boolean;
}>) {
  const id = useId();
  const [keyword, setKeyword] = useState(initial.keyword ?? "");
  const [place, setPlace] = useState(initial.place ?? "");
  const [kind, setKind] = useState<OpeningAlertKind>(initial.kind);
  const [employmentType, setEmploymentType] = useState<EmploymentType | "">(initial.employmentType ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || pending) return;
    const draft: OpeningAlertDraft = {
      kind,
      keyword: keyword.trim() || null,
      place: place.trim() || null,
      employmentType: kind === "job" && employmentType ? employmentType : null,
    };
    const checked = parseOpeningAlertInput(draft);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setError(null);
    startTransition(async () => {
      const failure = await onSave(draft);
      if (failure) setError(failure);
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div>
        <label htmlFor={`${id}-work`} className={FIELD_LABEL}>
          What work?
        </label>
        <Input
          id={`${id}-work`}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="Carpenter, electrician, site engineer"
          maxLength={ALERT_KEYWORD_MAX}
          autoComplete="off"
          enterKeyHint="next"
          className="mt-1.5 h-11 text-base sm:h-9 sm:text-sm"
          disabled={disabled}
        />
        <Chips label="From your passport" values={suggestions.work} current={keyword} onPick={setKeyword} />
      </div>

      <div>
        <label htmlFor={`${id}-place`} className={FIELD_LABEL}>
          Where?
        </label>
        <Input
          id={`${id}-place`}
          value={place}
          onChange={(event) => setPlace(event.target.value)}
          placeholder="Pune, Kharadi"
          maxLength={ALERT_PLACE_MAX}
          autoComplete="off"
          enterKeyHint="done"
          className="mt-1.5 h-11 text-base sm:h-9 sm:text-sm"
          disabled={disabled}
        />
        <Chips label="Your places" values={suggestions.places} current={place} onPick={setPlace} />
      </div>

      <fieldset disabled={disabled}>
        <legend className={FIELD_LABEL}>Alert me about</legend>
        <div role="radiogroup" aria-label="Alert me about" className="mt-1.5 grid grid-cols-3 gap-1 rounded-full bg-surface-muted p-1">
          {KIND_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={kind === option.value}
              onClick={() => setKind(option.value)}
              className={cn(
                "h-11 rounded-full text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:h-8",
                kind === option.value
                  ? "bg-white text-foreground shadow-[0_1px_2px_rgb(15_23_42/0.08)]"
                  : "text-text-secondary hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      {kind === "job" ? (
        <div>
          <label htmlFor={`${id}-type`} className={FIELD_LABEL}>
            Job type
          </label>
          <select
            id={`${id}-type`}
            value={employmentType}
            onChange={(event) => setEmploymentType(event.target.value as EmploymentType | "")}
            className={cn(fieldBase, "mt-1.5 h-11 px-3 text-base sm:h-9 sm:text-sm")}
            disabled={disabled}
          >
            <option value="">Any job type</option>
            {ALERT_EMPLOYMENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {employmentTypeLabel(type)}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-lg bg-[color-mix(in_srgb,var(--destructive)_7%,white)] px-3 py-2 text-sm leading-5 text-destructive">
          {error}
        </p>
      ) : null}

      <div className={cn("flex flex-col-reverse gap-2", compact ? "" : "sm:flex-row sm:items-center sm:justify-end")}>
        {onCancel ? (
          <Button type="button" variant="ghost" size="touch" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" size="touch" disabled={disabled || pending} aria-busy={pending}>
          <Plus aria-hidden />
          {pending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}

/**
 * Saves through the server action. The toast and refresh happen here, so every caller behaves the same.
 * The alerts page itself passes `manage: false`: a "Manage" button there would lead back to the same page.
 */
export function useSaveAlert(onSaved?: () => void, { manage = true }: Readonly<{ manage?: boolean }> = {}) {
  const router = useRouter();
  return async (draft: OpeningAlertDraft): Promise<string | null> => {
    const result = await createOpeningAlert(draft);
    if (!result.ok) return result.error;
    const action = manage ? { label: "Manage", onClick: () => router.push(OPENING_ALERTS_PATH) } : undefined;
    toast.success(SAVED_TOAST, { action });
    onSaved?.();
    router.refresh();
    return null;
  };
}

/** The "Get job alerts" sheet. */
export function OpeningAlertDialog({
  open,
  onOpenChange,
  initial,
  suggestions,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: OpeningAlertDraft;
  suggestions: AlertFormSuggestions;
}>) {
  const save = useSaveAlert(() => onOpenChange(false));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Get job alerts</DialogTitle>
          <DialogDescription>
            We&apos;ll notify you here when a new opening matches. At most 5 alert notifications a day.
          </DialogDescription>
        </DialogHeader>
        <div className="mt-4">
          {open ? (
            <AlertForm initial={initial} suggestions={suggestions} onSave={save} onCancel={() => onOpenChange(false)} />
          ) : null}
        </div>
        <DialogFooter className="mt-3 justify-start sm:justify-start">
          <Link
            href={OPENING_ALERTS_PATH}
            className="inline-flex min-h-11 items-center text-[13px] font-medium text-brand underline-offset-4 hover:underline sm:min-h-0"
          >
            See and manage your alerts
          </Link>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export type AlertMeState = "signed-out" | "new" | "saved" | "full";

const MANAGE_LINK =
  "inline-flex min-h-11 items-center px-1 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-9";

/**
 * "Alert me" for one search. Signed out, it asks to sign in and comes back.
 * With the same alert saved, it says so and links to manage it. At the limit
 * of 5, it links to the alerts page instead of opening the sheet.
 */
export function AlertMeButton({
  state,
  draft,
  suggestions,
  signInHref,
  label = "Alert me",
  className,
}: Readonly<{
  state: AlertMeState;
  draft: OpeningAlertDraft;
  suggestions: AlertFormSuggestions;
  signInHref: string;
  label?: string;
  className?: string;
}>) {
  const [open, setOpen] = useState(false);
  if (state === "signed-out") {
    return (
      <Button asChild variant="outline" size="touch" className={className}>
        <Link href={signInHref}>
          <Bell aria-hidden />
          Sign in to get alerts
        </Link>
      </Button>
    );
  }
  if (state === "saved") {
    return (
      <span className={cn("inline-flex flex-wrap items-center gap-x-2", className)}>
        <span className="inline-flex h-11 items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--brand)_8%,white)] px-3.5 text-sm font-medium text-brand ring-1 ring-brand/15 ring-inset sm:h-9">
          <BellRing aria-hidden className="size-4" />
          Alert on
        </span>
        <Link href={OPENING_ALERTS_PATH} className={MANAGE_LINK}>
          Manage
        </Link>
      </span>
    );
  }
  if (state === "full") {
    return (
      <Button asChild variant="outline" size="touch" className={className}>
        <Link href={OPENING_ALERTS_PATH}>
          <BellRing aria-hidden />
          Manage alerts
        </Link>
      </Button>
    );
  }
  return (
    <>
      <Button type="button" variant="outline" size="touch" className={className} onClick={() => setOpen(true)}>
        <Bell aria-hidden />
        {label}
      </Button>
      <OpeningAlertDialog open={open} onOpenChange={setOpen} initial={draft} suggestions={suggestions} />
    </>
  );
}
