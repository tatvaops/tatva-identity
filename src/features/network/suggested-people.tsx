"use client";

import Link from "next/link";
import { useMemo, useRef, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { Button } from "@/components/ui/button";
import { HubPersonRow } from "@/features/network/hub-person-row";
import { PersonRowAction } from "@/features/network/person-row-action";
import { addDismissed, dismissedStorageKey, parseDismissed, removeDismissed } from "@/features/network/network-hub-model";
import type { PublicProfile } from "@/lib/types/identity";

/*
 * Suggestions a member hid are remembered in this browser only (no server
 * write, nothing is sent to the other person). A blocked or full storage
 * falls back to memory, so Hide still works until the page reloads.
 */
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent) {
  if (event.key) memory.delete(event.key);
  else memory.clear();
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

function readStore(key: string): string {
  const cached = memory.get(key);
  if (cached !== undefined) return cached;
  let stored = "";
  try {
    stored = window.localStorage.getItem(key) ?? "";
  } catch {
    stored = "";
  }
  memory.set(key, stored);
  return stored;
}

function writeStore(key: string, ids: readonly string[]) {
  const value = JSON.stringify(ids);
  memory.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode or a full disk: memory keeps it for this visit.
  }
  emit();
}

export type SuggestionItem = { person: PublicProfile; reason: string | null };

/**
 * Feature: messaging-network-hub
 * Suggested people with an honest reason line, Connect in place and a local
 * Hide with undo. `limit` shows the first few that are not hidden.
 */
export function SuggestedPeople({
  userId,
  items,
  limit,
}: Readonly<{ userId: string; items: SuggestionItem[]; limit?: number }>) {
  const key = dismissedStorageKey(userId);
  const raw = useSyncExternalStore(
    subscribe,
    () => readStore(key),
    () => "",
  );
  const hidden = useMemo(() => new Set(parseDismissed(raw)), [raw]);
  const listRef = useRef<HTMLDivElement>(null);
  const visible = items.filter((item) => !hidden.has(item.person.id));
  const shown = typeof limit === "number" ? visible.slice(0, limit) : visible;

  function hide(person: PublicProfile) {
    // Keep keyboard focus in the list: the next row's Hide, or the list itself.
    const at = shown.findIndex((item) => item.person.id === person.id);
    const next = shown[at + 1] ?? shown[at - 1];
    writeStore(key, addDismissed(parseDismissed(readStore(key)), person.id));
    requestAnimationFrame(() => {
      const root = listRef.current;
      if (!root) return;
      const target = next
        ? root.querySelector<HTMLElement>(`[data-hide-suggestion="${next.person.id}"]`)
        : null;
      (target ?? root).focus({ preventScroll: !target });
    });
    toast(`${person.fullName} is hidden from your suggestions on this device`, {
      action: {
        label: "Undo",
        onClick: () => writeStore(key, removeDismissed(parseDismissed(readStore(key)), person.id)),
      },
    });
  }

  return (
    <div ref={listRef} tabIndex={-1} className="outline-none">
      {shown.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border-strong bg-white/70 px-4 py-4 text-sm leading-6 text-text-secondary" role="status">
          <p className="font-medium text-foreground">You are up to date with suggestions</p>
          <p className="mt-0.5">
            The directory lists every published passport.{" "}
            <Link href="/people" className="font-medium text-brand underline-offset-4 hover:underline">
              Browse people
            </Link>
          </p>
        </div>
      ) : (
        <DirectoryList aria-label="Suggested people">
          {shown.map(({ person, reason }) => (
            <DirectoryListItem key={person.id}>
              <HubPersonRow
                person={person}
                reason={reason}
                action={<PersonRowAction profileId={person.id} name={person.fullName} />}
                corner={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    data-hide-suggestion={person.id}
                    className="hit-area size-9 rounded-full text-muted-foreground hover:text-foreground sm:size-8"
                    aria-label={`Hide ${person.fullName} from suggestions`}
                    onClick={() => hide(person)}
                  >
                    <X aria-hidden />
                  </Button>
                }
              />
            </DirectoryListItem>
          ))}
        </DirectoryList>
      )}
    </div>
  );
}
