"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/** Stable text form of a form's current values, for dirty checks. */
function snapshotForm(form: HTMLFormElement) {
  const entries: [string, string][] = [];
  new FormData(form).forEach((value, key) => {
    entries.push([key, typeof value === "string" ? value : value.name]);
  });
  return JSON.stringify(entries.map(([key, value]) => [key, value.replace(/\r\n?/g, "\n")]));
}

/**
 * The same text form built from each control's default (server-rendered)
 * state rather than what the DOM currently holds, so values a browser restores
 * on reload before hydration still read as unsaved edits.
 */
function snapshotDefaults(form: HTMLFormElement) {
  const entries: [string, string][] = [];
  for (const element of Array.from(form.elements)) {
    if (element instanceof HTMLInputElement) {
      if (!element.name || element.disabled) continue;
      const type = element.type;
      if (type === "submit" || type === "button" || type === "reset" || type === "image") continue;
      if (type === "checkbox" || type === "radio") {
        if (element.defaultChecked) entries.push([element.name, element.value]);
      } else if (type === "file") {
        entries.push([element.name, ""]);
      } else {
        entries.push([element.name, element.defaultValue]);
      }
    } else if (element instanceof HTMLSelectElement) {
      if (!element.name || element.disabled) continue;
      const options = Array.from(element.options);
      const chosen = options.filter((option) => option.defaultSelected);
      if (element.multiple) {
        for (const option of chosen) entries.push([element.name, option.value]);
      } else {
        const option = chosen[chosen.length - 1] ?? options.find((item) => !item.disabled);
        if (option) entries.push([element.name, option.value]);
      }
    } else if (element instanceof HTMLTextAreaElement) {
      if (!element.name || element.disabled) continue;
      entries.push([element.name, element.defaultValue]);
    }
  }
  return JSON.stringify(entries.map(([key, value]) => [key, value.replace(/\r\n?/g, "\n")]));
}

/**
 * Feature settings-unsaved-guard: tracks which settings forms differ from what
 * was last saved, warns before the tab closes, saves dirty forms on
 * Ctrl/Cmd+S, and can discard edits by remounting a form.
 */
export function useUnsavedForms<K extends string>(enabled: boolean) {
  const forms = useRef(new Map<K, HTMLFormElement>());
  const baselines = useRef(new Map<K, string>());
  const [dirty, setDirty] = useState<readonly K[]>([]);
  const [epochs, setEpochs] = useState<Partial<Record<K, number>>>({});

  const setKeyDirty = useCallback((key: K, isDirty: boolean) => {
    setDirty((previous) => {
      if (previous.includes(key) === isDirty) return previous;
      return isDirty ? [...previous, key] : previous.filter((item) => item !== key);
    });
  }, []);

  const check = useCallback(
    (key: K) => {
      const form = forms.current.get(key);
      const baseline = baselines.current.get(key);
      if (!form || baseline === undefined) return;
      setKeyDirty(key, snapshotForm(form) !== baseline);
    },
    [setKeyDirty],
  );

  /** Spread onto a <form>: registers it and re-checks on every edit. */
  const formProps = (key: K) => ({
    ref: (node: HTMLFormElement | null) => {
      if (!node) {
        forms.current.delete(key);
        return;
      }
      forms.current.set(key, node);
      if (!baselines.current.has(key)) baselines.current.set(key, snapshotDefaults(node));
    },
    onChange: () => {
      if (!enabled) return;
      check(key);
      // Controlled fields (the handle input) may rewrite what was typed on the
      // next render without another change event, so compare again after it.
      window.setTimeout(() => check(key), 0);
    },
  });

  // Once mounted, pick up values the browser restored before hydration.
  useEffect(() => {
    if (!enabled) return;
    for (const key of Array.from(forms.current.keys())) check(key);
  }, [enabled, check]);

  /** React key for a form, bumped by discard so it remounts with saved values. */
  const formKey = (key: K) => `${key}-${epochs[key] ?? 0}`;

  /** After a successful save: what is in the form is now the saved state. */
  const markClean = useCallback(
    (key: K) => {
      const form = forms.current.get(key);
      if (form) baselines.current.set(key, snapshotForm(form));
      setKeyDirty(key, false);
    },
    [setKeyDirty],
  );

  const discardAll = useCallback(() => {
    const keys = dirty;
    for (const key of keys) baselines.current.delete(key);
    setEpochs((previous) => {
      const next = { ...previous };
      for (const key of keys) next[key] = (previous[key] ?? 0) + 1;
      return next;
    });
    setDirty([]);
  }, [dirty]);

  const saveAll = useCallback(() => {
    for (const key of dirty) forms.current.get(key)?.requestSubmit();
  }, [dirty]);

  const hasDirty = enabled && dirty.length > 0;

  useEffect(() => {
    if (!hasDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveAll();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [hasDirty, saveAll]);

  return { dirty: enabled ? dirty : [], formProps, formKey, markClean, discardAll, saveAll };
}

export function UnsavedChangesBar({
  labels,
  saving,
  onSave,
  onDiscard,
}: Readonly<{ labels: string[]; saving: boolean; onSave: () => void; onDiscard: () => void }>) {
  if (labels.length === 0) return null;
  return (
    <div
      role="region"
      aria-label="Unsaved changes"
      // 0.75rem above the member shell's tab bar, or above the home indicator where there is none.
      className="fixed inset-x-3 bottom-[calc(var(--shell-bottom-bar,calc(3.5rem+1px+env(safe-area-inset-bottom)))+var(--shell-bottom-safe,0px)+0.75rem)] z-30 mx-auto max-w-xl motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-200 md:bottom-6"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-ink px-3.5 py-2.5 text-white shadow-[0_18px_48px_-12px_rgba(11,18,36,0.55)] sm:flex-nowrap sm:px-4">
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="text-sm font-medium">Unsaved changes</p>
          <p className="truncate text-xs text-white/65">{labels.join(" · ")}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <kbd className="mr-1 hidden rounded border border-white/20 px-1.5 py-0.5 font-sans text-[11px] text-white/60 md:inline">
            Ctrl S
          </kbd>
          <Button
            type="button"
            variant="ghost"
            className="h-11 text-white/80 hover:bg-white/10 hover:text-white focus-visible:ring-white focus-visible:ring-offset-ink sm:h-9"
            disabled={saving}
            onClick={onDiscard}
          >
            Discard
          </Button>
          <Button
            type="button"
            className="h-11 min-w-28 focus-visible:ring-white focus-visible:ring-offset-ink sm:h-9"
            disabled={saving}
            aria-busy={saving}
            onClick={onSave}
          >
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>
    </div>
  );
}
