"use client";

import { useEffect, useRef, useState } from "react";
import { Check, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { parseStoredDraft, sameDraft, serializeDraft, type StoredDraft } from "@/lib/domain/posting-ui-draft";

const SAVE_DELAY_MS = 700;

function formatSavedAt(savedAt: number) {
  const date = new Date(savedAt);
  const today = new Date();
  const time = date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  if (date.toDateString() === today.toDateString()) return `today at ${time}`;
  return `${date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} at ${time}`;
}

function readStorage(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null) {
  try {
    if (value == null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/**
 * posting-draft-autosave: keeps an in-progress posting in this browser,
 * offers to restore it on return, and warns before the tab closes with
 * unsaved changes. Drafts never leave the device.
 */
export function PostingDraft<T>({
  storageKey,
  values,
  initial,
  submitting,
  coerce,
  onRestore,
}: Readonly<{
  storageKey: string;
  values: T;
  initial: T;
  submitting: boolean;
  coerce: (raw: unknown) => T | null;
  onRestore: (values: T) => void;
}>) {
  const [phase, setPhase] = useState<"checking" | "prompt" | "ready">("checking");
  const [pending, setPending] = useState<StoredDraft<T> | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const coerceRef = useRef(coerce);
  const initialRef = useRef(initial);
  const dirty = !sameDraft(values, initial);

  // Look for a stored draft once, after hydration (localStorage is client only).
  useEffect(() => {
    const found = parseStoredDraft(readStorage(storageKey), coerceRef.current, initialRef.current, Date.now());
    setPending(found);
    setPhase(found ? "prompt" : "ready");
  }, [storageKey]);

  // Typing while the restore prompt is showing counts as declining it, so the
  // new work is autosaved instead of being lost behind the old draft.
  if (phase === "prompt" && dirty) {
    setPhase("ready");
    setPending(null);
  }

  // Debounced autosave. Clears the draft while publishing (whatever the phase,
  // so an ignored prompt does not come back after a publish); if publishing
  // fails the effect runs again and the draft is saved back.
  useEffect(() => {
    if (submitting) {
      writeStorage(storageKey, null);
      return;
    }
    if (phase !== "ready") return;
    if (!dirty) {
      writeStorage(storageKey, null);
      return;
    }
    const timer = window.setTimeout(() => {
      const now = Date.now();
      if (writeStorage(storageKey, serializeDraft(values, now))) setSavedAt(now);
    }, SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [values, dirty, submitting, phase, storageKey]);

  // Native "leave site?" prompt while there are unsaved edits.
  useEffect(() => {
    if (!dirty || submitting) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty, submitting]);

  if (phase === "prompt" && pending) {
    return (
      <div
        role="region"
        aria-label="Unsaved draft"
        className="flex flex-col gap-3 rounded-lg border border-brand/30 bg-[color-mix(in_srgb,var(--brand)_6%,white)] p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4"
      >
        <p className="flex items-start gap-2.5 text-sm leading-6 text-foreground">
          <History className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
          <span>
            <span className="font-medium">You have an unsaved draft</span>
            <span className="text-text-secondary"> from {formatSavedAt(pending.savedAt)}, kept on this device.</span>
          </span>
        </p>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
          <Button
            type="button"
            className="h-11 sm:h-9"
            onClick={() => {
              onRestore(pending.values);
              setSavedAt(pending.savedAt);
              setPending(null);
              setPhase("ready");
            }}
          >
            Restore draft
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 sm:h-9"
            onClick={() => {
              writeStorage(storageKey, null);
              setPending(null);
              setPhase("ready");
            }}
          >
            Discard
          </Button>
        </div>
      </div>
    );
  }

  return (
    <p className="flex min-h-5 items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
      {phase === "ready" && dirty && savedAt ? (
        <>
          <Check className="size-3.5 text-verify" aria-hidden />
          Draft saved on this device {formatSavedAt(savedAt)}
        </>
      ) : phase === "ready" ? (
        "Changes are saved as a draft on this device while you type."
      ) : null}
    </p>
  );
}
