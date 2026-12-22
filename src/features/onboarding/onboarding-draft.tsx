"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { History } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  draftFieldsEqual,
  onboardingDraftKey,
  parseOnboardingDraft,
  serializeOnboardingDraft,
  type OnboardingDraft,
  type OnboardingDraftFields,
} from "@/lib/domain/onboarding-ui-draft";

const AUTOSAVE_DELAY_MS = 600;

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function subscribeStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function formatSavedAt(savedAt: number) {
  return new Date(savedAt).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * Feature settings-onboarding-draft-autosave: keeps onboarding answers on this
 * device while the person types, and offers them back on the next visit.
 * Nothing is written until they change something, and a found draft is only
 * applied when they choose to restore it. While a found draft is waiting for
 * Restore or Discard, autosave is paused so typing never overwrites it.
 */
export function useOnboardingDraft({
  enabled,
  profileId,
  fields,
  baseline,
}: {
  enabled: boolean;
  profileId: string;
  fields: OnboardingDraftFields;
  baseline: OnboardingDraftFields;
}) {
  const key = onboardingDraftKey(profileId);
  const raw = useSyncExternalStore(
    subscribeStorage,
    () => {
      if (!enabled) return null;
      const value = readStorage(key);
      // Expired drafts are not offered; the next autosave or completion replaces them.
      return value && parseOnboardingDraft(value, Date.now()) ? value : null;
    },
    () => null,
  );
  const stored = useMemo(() => parseOnboardingDraft(raw), [raw]);
  const [resolved, setResolved] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const edited = !draftFieldsEqual(fields, baseline);
  // A draft from an earlier visit that the person has not restored or discarded yet.
  const unresolved = Boolean(enabled && stored && !resolved && !draftFieldsEqual(stored.fields, fields));

  // Autosave after a short pause, once the person has actually changed something.
  // Never while an earlier draft is still on offer: typing must not replace it.
  useEffect(() => {
    if (!enabled || !edited || unresolved) return;
    const timer = window.setTimeout(() => {
      const now = Date.now();
      try {
        window.localStorage.setItem(key, serializeOnboardingDraft(fields, now));
        setSavedAt(now);
      } catch {
        // Quota or privacy mode: autosave is best-effort.
      }
      // From here the stored draft is this session's own, so it is never offered back.
      setResolved(true);
    }, AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, edited, unresolved, fields, key]);

  const clear = useCallback(() => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore unavailable storage.
    }
    setSavedAt(null);
  }, [key]);

  const offer: OnboardingDraft | null = unresolved ? stored : null;

  return {
    offer,
    savedAt: enabled ? savedAt : null,
    /** Call after applying offer.fields. */
    markRestored: () => setResolved(true),
    discard: () => {
      clear();
      setResolved(true);
    },
    clear,
  };
}

export function DraftResumeBanner({
  draft,
  onRestore,
  onDiscard,
}: Readonly<{ draft: OnboardingDraft; onRestore: () => void; onDiscard: () => void }>) {
  return (
    <div
      role="region"
      aria-label="Unsaved onboarding answers"
      className="flex flex-col gap-3 rounded-lg border border-brand/25 bg-secondary/60 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4"
    >
      <div className="flex min-w-0 items-start gap-3">
        <History className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">Pick up where you left off?</p>
          <p className="mt-0.5 text-xs leading-5 text-text-secondary">
            Answers from {formatSavedAt(draft.savedAt)} are saved on this device only.
          </p>
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button type="button" variant="ghost" className="h-11 sm:h-9" onClick={onDiscard}>
          Discard
        </Button>
        <Button type="button" className="h-11 sm:h-9" onClick={onRestore}>
          Restore answers
        </Button>
      </div>
    </div>
  );
}

export function DraftSavedNote({ savedAt }: Readonly<{ savedAt: number | null }>) {
  return (
    <p className="text-xs text-muted-foreground" role="status" aria-live="polite">
      {savedAt
        ? `Draft saved on this device at ${new Date(savedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`
        : ""}
    </p>
  );
}
