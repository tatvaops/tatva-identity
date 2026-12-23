"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { formatDistanceToNow } from "date-fns";
import { CloudOff, History } from "lucide-react";
import {
  ENTRY_DRAFT_FIELDS,
  entryDraftKey,
  isDraftMeaningful,
  parseEntryDraft,
  serializeEntryDraft,
  type EntryDraft,
  type EntryDraftMedia,
} from "@/lib/domain/journal-ui-draft";
import { cn } from "@/lib/utils";

type DraftStatus = { kind: "idle" } | { kind: "saved"; at: number } | { kind: "restored"; at: number } | { kind: "unavailable" };

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

type FieldElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function fieldElement(form: HTMLFormElement, name: string): FieldElement | null {
  const element = form.elements.namedItem(name);
  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement
  ) {
    return element;
  }
  return null;
}

/** The value a field opened with, which a reset puts back. */
function defaultFieldValue(element: FieldElement): string {
  if (element instanceof HTMLSelectElement) {
    return [...element.options].find((option) => option.defaultSelected)?.value ?? element.options[0]?.value ?? "";
  }
  return element.defaultValue;
}

function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/**
 * Whether this browser keeps an unpublished entry for the journal, read without
 * mounting the form, so a folded composer can open itself instead of hiding the
 * draft. False on the server, without a member id, and with drafts off (no slug).
 */
export function useStoredEntryDraft(slug: string | undefined, userId?: string | null): boolean {
  const key = slug && userId ? entryDraftKey(slug, userId) : null;
  return useSyncExternalStore(
    subscribeToStorage,
    () => {
      if (!key) return false;
      try {
        return parseEntryDraft(storage()?.getItem(key)) !== null;
      } catch {
        return false;
      }
    },
    () => false,
  );
}

/**
 * Feature: projects-journal-entry-draft (with EntryWordCount).
 * Keeps an unfinished weekly entry in this browser's localStorage, scoped to
 * the journal and the signed-in member, and puts it back when the composer
 * opens again. Nothing is sent to the server until the member publishes.
 * Pass no slug to turn it off. Without a member id nothing is stored or
 * restored, so one account never sees another's draft on a shared device.
 */
export function useEntryDraft({
  slug,
  userId,
  formRef,
  mediaRef,
  onRestore,
}: Readonly<{
  slug: string | undefined;
  userId?: string | null;
  formRef: RefObject<HTMLFormElement | null>;
  /** The attached media as of the latest change, read when the draft is written. */
  mediaRef: RefObject<EntryDraftMedia[]>;
  onRestore: (draft: { media: EntryDraftMedia[]; content: string }) => void;
}>) {
  const key = slug && userId ? entryDraftKey(slug, userId) : null;
  const legacyKey = slug ? entryDraftKey(slug) : null;
  const [status, setStatus] = useState<DraftStatus>({ kind: "idle" });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoreRef = useRef(onRestore);

  useEffect(() => {
    restoreRef.current = onRestore;
  }, [onRestore]);

  // Restore once after hydration: localStorage only exists in the browser.
  useEffect(() => {
    const form = formRef.current;
    const store = storage();
    // Drafts saved before keys carried a member id cannot be attributed to anyone: drop them.
    if (legacyKey) {
      try {
        store?.removeItem(legacyKey);
      } catch {
        // Storage is blocked; there is nothing to clean up.
      }
    }
    if (!key || !form) return;
    if (!store) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage after mount
      setStatus({ kind: "unavailable" });
      return;
    }
    const draft = parseEntryDraft(store.getItem(key));
    if (!draft) {
      store.removeItem(key);
      return;
    }
    for (const field of ENTRY_DRAFT_FIELDS) {
      const value = draft.fields[field];
      const element = fieldElement(form, field);
      if (element && value !== undefined) element.value = value;
    }
    restoreRef.current({ media: draft.media, content: draft.fields.content ?? "" });
    setStatus({ kind: "restored", at: draft.savedAt });
  }, [key, legacyKey, formRef]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const write = useCallback(
    () => {
      const media = mediaRef.current ?? [];
      const form = formRef.current;
      const store = storage();
      if (!key || !form || !store) return;
      const fields: EntryDraft["fields"] = {};
      // Only what the member changed makes a draft: a field still holding the value the
      // form opened with (the journal's city, this week's number) is not their writing.
      const changed: EntryDraft["fields"] = {};
      for (const field of ENTRY_DRAFT_FIELDS) {
        const element = fieldElement(form, field);
        if (!element) continue;
        fields[field] = element.value;
        if (element.value !== defaultFieldValue(element)) changed[field] = element.value;
      }
      const draft: EntryDraft = { fields, media, savedAt: Date.now() };
      try {
        if (isDraftMeaningful({ fields: changed, media })) {
          store.setItem(key, serializeEntryDraft(draft));
          setStatus({ kind: "saved", at: draft.savedAt });
        } else {
          store.removeItem(key);
          setStatus({ kind: "idle" });
        }
      } catch {
        setStatus({ kind: "unavailable" });
      }
    },
    [formRef, key, mediaRef],
  );

  /** Save shortly after the member stops typing or changes media. */
  const schedule = useCallback(() => {
    if (!key) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(write, 600);
  }, [key, write]);

  /** Forget the stored draft (after publishing). */
  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    if (key) storage()?.removeItem(key);
    setStatus({ kind: "idle" });
  }, [key]);

  /** Forget the draft and empty the form. */
  const discard = useCallback(() => {
    clear();
    formRef.current?.reset();
    restoreRef.current({ media: [], content: "" });
  }, [clear, formRef]);

  return { enabled: Boolean(key), status, schedule, clear, discard };
}

export function EntryDraftStatus({
  status,
  onDiscard,
}: Readonly<{ status: DraftStatus; onDiscard: () => void }>) {
  if (status.kind === "idle") return null;
  if (status.kind === "unavailable") {
    return (
      <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <CloudOff className="size-3.5" aria-hidden />
        This browser is not keeping drafts. Publish before leaving the page.
      </p>
    );
  }
  const when = formatDistanceToNow(new Date(status.at), { addSuffix: true });
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-3 py-2 text-xs",
        status.kind === "restored" ? "border border-brand/25 bg-secondary/70 text-foreground" : "text-muted-foreground",
      )}
      role={status.kind === "restored" ? "status" : undefined}
    >
      <span className="inline-flex items-center gap-1.5">
        <History className="size-3.5 shrink-0" aria-hidden />
        {status.kind === "restored"
          ? `Unpublished draft restored from ${when}. It is kept only on this device.`
          : `Draft saved on this device ${when}.`}
      </span>
      <button
        type="button"
        onClick={onDiscard}
        className="inline-flex min-h-11 items-center font-medium text-destructive underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-7"
      >
        Discard draft
      </button>
    </div>
  );
}

/** Live character count against the limit for the entry detail. Not a live region: it would speak on every key. */
export function EntryWordCount({ id, text, max }: Readonly<{ id: string; text: string; max: number }>) {
  const near = text.length > max * 0.9;
  return (
    <p id={id} className={cn("mt-1.5 text-right text-xs tabular-nums text-muted-foreground", near && "font-medium text-warning")}>
      {text.length.toLocaleString("en-IN")} / {max.toLocaleString("en-IN")} characters
    </p>
  );
}
