"use client";

/**
 * Feature: messaging-draft-autosave
 * Per-thread message drafts kept in this browser's localStorage, scoped to the
 * signed-in profile. Nothing is sent to the server until the person presses Send.
 */
import { useMemo, useSyncExternalStore } from "react";
import { draftKey, draftedConversationIds, draftedConversations, parseDraft, serialiseDraft } from "@/lib/domain/messaging-ui-inbox";

const CHANGE_EVENT = "identiti:message-drafts";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null; // Private mode or blocked storage: drafts silently stay in memory only.
  }
}

export function writeDraft(selfId: string, conversationId: string, body: string) {
  const store = storage();
  if (!store) return;
  const key = draftKey(selfId, conversationId);
  try {
    if (body.trim()) store.setItem(key, serialiseDraft(body));
    else store.removeItem(key);
  } catch {
    return; // Quota exceeded: keep typing, just without persistence.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function clearDraft(selfId: string, conversationId: string) {
  writeDraft(selfId, conversationId, "");
}

/** The saved draft for one thread ("" when none, on the server, or when disabled). */
export function useStoredDraft(selfId: string, conversationId: string, enabled: boolean): string {
  return useSyncExternalStore(
    subscribe,
    () => (enabled ? parseDraft(storage()?.getItem(draftKey(selfId, conversationId))) : ""),
    () => "",
  );
}

function storedEntries(): [string, string | null][] {
  const store = storage();
  if (!store) return [];
  const entries: [string, string | null][] = [];
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i);
    if (key) entries.push([key, store.getItem(key)]);
  }
  return entries;
}

function draftedSnapshot(selfId: string) {
  return draftedConversationIds(storedEntries(), selfId).join("|");
}

/** Stable string snapshot (useSyncExternalStore compares by identity). */
function draftTextSnapshot(selfId: string) {
  const drafts = draftedConversations(storedEntries(), selfId);
  return drafts.length > 0 ? JSON.stringify(drafts) : "";
}

/** Conversation ids that hold an unsent draft for this profile. */
export function useDraftedConversations(selfId: string, enabled: boolean): ReadonlySet<string> {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => (enabled ? draftedSnapshot(selfId) : ""),
    () => "",
  );
  return useMemo(() => new Set(snapshot.split("|").filter(Boolean)), [snapshot]);
}

/** Unsent draft text by conversation id for this profile (empty on the server and when disabled). */
export function useConversationDrafts(selfId: string, enabled: boolean): ReadonlyMap<string, string> {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => (enabled ? draftTextSnapshot(selfId) : ""),
    () => "",
  );
  return useMemo(() => {
    if (!snapshot) return new Map<string, string>();
    try {
      return new Map(JSON.parse(snapshot) as [string, string][]);
    } catch {
      return new Map<string, string>();
    }
  }, [snapshot]);
}
