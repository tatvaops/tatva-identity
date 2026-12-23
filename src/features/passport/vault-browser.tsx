"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { ArrowDownUp, ExternalLink, FileText, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { createPrivateDocumentUrl, deletePrivateDocument } from "@/lib/actions/media";
import {
  filterSortDocuments,
  isVaultSort,
  VAULT_SORT_LABEL,
  type VaultSort,
} from "@/lib/domain/passport-ui-helpers";
import { postedAgo } from "@/lib/domain/posted-ago";
import { cn } from "@/lib/utils";

/** Feature key: passport-vault-browser */
export const PASSPORT_VAULT_BROWSER_KEY = "passport-vault-browser";

export type VaultDocument = { id: string; label: string; createdAt: string };

type Busy = { kind: "open" | "delete"; id: string } | null;

/** A signed link the browser would not open in a new tab by itself: offered as a link to tap. */
type Ready = { id: string; url: string } | null;

/** createPrivateDocumentUrl signs links for 60 seconds; the offer goes a little before that. */
const READY_MS = 55_000;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const subscribeNever = () => () => {};

/** False on the server and during hydration, true once the client has taken over. */
function useHydrated() {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

/**
 * One date label for the whole vault. The server and the hydration pass use
 * UTC (identical on both sides); after hydration every date switches to the
 * viewer's timezone, so the summary and the rows can never disagree.
 */
function absoluteDate(date: Date, hydrated: boolean) {
  if (hydrated) return format(date, "d MMM yyyy");
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

function dates(value: string, hydrated: boolean) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  // The app's own relative time ("12 hours ago", "just now"), never "about 12 hours ago".
  return { absolute: absoluteDate(date, hydrated), relative: (postedAgo(value) ?? "").toLowerCase() };
}

/** The upload date of a vault file, formatted the same way as the rows of VaultBrowser. */
export function VaultDate({ value }: Readonly<{ value: string }>) {
  const hydrated = useHydrated();
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return <time dateTime={date.toISOString()}>{absoluteDate(date, hydrated)}</time>;
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function Highlight({ text, query }: { text: string; query: string }) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return <>{text}</>;
  const pattern = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "ig");
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <mark key={index} className="rounded-sm bg-brand/10 px-0.5 text-foreground">
            {part}
          </mark>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

/**
 * The owner's private documents with search (press "/" to focus), sort,
 * open via a short-lived signed link, and a two-step delete so a file is
 * never removed by a single mis-tap. Search, sort, the confirm step, the
 * optimistic removal and the toast all belong to passport-vault-browser:
 * with the flag off the list behaves like the earlier plain one.
 */
export function VaultBrowser({ documents }: Readonly<{ documents: VaultDocument[] }>) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<VaultSort>("newest");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [removed, setRemoved] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [ready, setReady] = useState<Ready>(null);
  const [pending, start] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);
  const searchId = useId();
  const sortId = useId();
  const statusId = useId();
  const toolsEnabled = useFeature(PASSPORT_VAULT_BROWSER_KEY);
  const hydrated = useHydrated();

  const live = useMemo(() => documents.filter((doc) => !removed.has(doc.id)), [documents, removed]);
  const activeQuery = toolsEnabled ? query : "";
  const visible = useMemo(
    () => filterSortDocuments(live, activeQuery, toolsEnabled ? sort : "newest"),
    [live, activeQuery, sort, toolsEnabled],
  );

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => setReady(null), READY_MS);
    return () => window.clearTimeout(timer);
  }, [ready]);

  useEffect(() => {
    if (!toolsEnabled) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      if (!searchRef.current) return;
      event.preventDefault();
      searchRef.current.focus();
      searchRef.current.select();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toolsEnabled]);

  function cancelDelete(id: string) {
    setConfirming(null);
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>(`[data-delete-trigger="${CSS.escape(id)}"]`)?.focus();
    });
  }

  const isBusy = (kind: "open" | "delete", id: string) => pending && busy?.kind === kind && busy.id === id;

  function open(doc: VaultDocument) {
    setError(null);
    setReady(null);
    // The tab opens during the tap itself: phone browsers block a new tab opened after a wait,
    // and the signed link takes a moment to arrive. The address follows once it does.
    const tab = window.open("", "_blank");
    if (tab) {
      tab.opener = null;
      try {
        tab.document.title = "Opening document…";
        tab.document.body.textContent = "Opening your document…";
      } catch {
        // A browser that does not allow writing to the blank tab still loads the link below.
      }
    }
    setBusy({ kind: "open", id: doc.id });
    start(async () => {
      let result: Awaited<ReturnType<typeof createPrivateDocumentUrl>>;
      try {
        result = await createPrivateDocumentUrl(doc.id);
      } catch {
        tab?.close();
        setError("Could not open that document. Check your connection and try again.");
        return;
      }
      if (!result.ok || !result.id) {
        tab?.close();
        setError(result.ok ? "Could not open that document." : result.error);
        return;
      }
      if (tab && !tab.closed) {
        tab.location.replace(result.id);
        return;
      }
      // No tab (blocked, or closed while the link was signed): offer the link to tap instead.
      setReady({ id: doc.id, url: result.id });
    });
  }

  function remove(doc: VaultDocument) {
    setBusy({ kind: "delete", id: doc.id });
    start(async () => {
      const result = await deletePrivateDocument(doc.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      setConfirming(null);
      // With passport-vault-browser off this is the earlier plain delete:
      // no optimistic removal and no toast, the refreshed list is the feedback.
      if (toolsEnabled) {
        setRemoved((prev) => new Set(prev).add(doc.id));
        toast.success("Document deleted", { description: doc.label });
      }
      router.refresh();
    });
  }

  const showTools = toolsEnabled && live.length > 1;

  return (
    <section aria-labelledby="vault-list-title" className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="vault-list-title" className="type-section">
          Your documents
        </h2>
        {live.length > 0 ? (
          <p className="type-meta" id={statusId} aria-live="polite">
            {activeQuery.trim() ? `${visible.length} of ${live.length}` : live.length} {live.length === 1 ? "file" : "files"}
          </p>
        ) : null}
      </div>

      {showTools ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <label htmlFor={searchId} className="sr-only">
              Search documents
            </label>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              ref={searchRef}
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && query) {
                  event.preventDefault();
                  setQuery("");
                }
              }}
              placeholder="Search by label"
              aria-describedby={statusId}
              className="h-11 pr-10 pl-9 sm:h-10"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  searchRef.current?.focus();
                }}
                className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Clear search"
              >
                <X className="size-4" aria-hidden />
              </button>
            ) : (
              <kbd
                aria-hidden
                className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded border border-border bg-surface-muted px-1.5 font-mono text-[11px] text-muted-foreground sm:block"
              >
                /
              </kbd>
            )}
          </div>
          <div className="relative shrink-0">
            <label htmlFor={sortId} className="sr-only">
              Sort documents
            </label>
            <ArrowDownUp className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <select
              id={sortId}
              value={sort}
              onChange={(event) => {
                const next = event.target.value;
                if (isVaultSort(next)) setSort(next);
              }}
              className="h-11 w-full appearance-none rounded-md border border-border bg-white pr-8 pl-9 text-sm text-foreground focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none sm:h-10 sm:w-auto"
            >
              {(Object.keys(VAULT_SORT_LABEL) as VaultSort[]).map((key) => (
                <option key={key} value={key}>
                  {VAULT_SORT_LABEL[key]}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {live.length === 0 ? (
        <EmptyState
          title="No documents yet"
          body="Add certificates, KYC files or drawings you may need for verification."
        />
      ) : visible.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-white px-4 py-8 text-center">
          <p className="text-sm font-medium text-foreground">No documents match “{query.trim()}”</p>
          <Button type="button" variant="outline" size="sm" className="mt-3 h-11 sm:h-9" onClick={() => setQuery("")}>
            Clear search
          </Button>
        </div>
      ) : (
        <DirectoryList>
          {visible.map((doc) => {
            const when = dates(doc.createdAt, hydrated);
            const isConfirming = toolsEnabled && confirming === doc.id;
            return (
              <DirectoryListItem
                key={doc.id}
                className={cn(
                  "flex flex-col gap-3 px-3.5 py-3.5 transition-colors duration-200 motion-reduce:transition-none sm:flex-row sm:items-center sm:justify-between sm:px-4",
                  isConfirming && "bg-destructive/5",
                )}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-muted text-muted-foreground" aria-hidden>
                    <FileText className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium text-foreground">
                      <Highlight text={doc.label} query={activeQuery} />
                    </p>
                    {when ? (
                      <p className="text-xs text-muted-foreground">
                        Added{" "}
                        <time dateTime={doc.createdAt}>{when.absolute}</time>
                        <span aria-hidden> · </span>
                        <span className="sr-only">, </span>
                        <span suppressHydrationWarning>{when.relative}</span>
                      </p>
                    ) : null}
                    {ready?.id === doc.id ? (
                      <p className="mt-1.5 text-sm" role="status">
                        <a
                          href={ready.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-11 items-center gap-1.5 font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
                          onClick={() => window.setTimeout(() => setReady(null), 0)}
                        >
                          <ExternalLink className="size-3.5" aria-hidden />
                          Your file is ready. Open it
                        </a>
                        <span className="text-xs text-muted-foreground"> · this link works for one minute</span>
                      </p>
                    ) : null}
                  </div>
                </div>
                {isConfirming ? (
                  <div
                    role="group"
                    aria-label={`Confirm deleting ${doc.label}`}
                    className="flex shrink-0 flex-wrap items-center gap-2 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        event.preventDefault();
                        cancelDelete(doc.id);
                      }
                    }}
                  >
                    <p className="w-full text-xs font-medium text-destructive sm:w-auto">Delete permanently?</p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-11 flex-1 sm:h-8 sm:flex-none"
                      disabled={pending}
                      autoFocus
                      onClick={() => cancelDelete(doc.id)}
                    >
                      Keep
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="h-11 flex-1 gap-1.5 bg-destructive text-white hover:bg-destructive/90 sm:h-8 sm:flex-none"
                      disabled={pending}
                      aria-busy={isBusy("delete", doc.id)}
                      onClick={() => remove(doc)}
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                      {isBusy("delete", doc.id) ? "Deleting…" : "Delete"}
                    </Button>
                  </div>
                ) : (
                  <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-11 gap-1.5 sm:h-8"
                      disabled={pending}
                      aria-busy={isBusy("open", doc.id)}
                      aria-label={`Open ${doc.label} in a new tab`}
                      onClick={() => open(doc)}
                    >
                      <ExternalLink className="size-3.5" aria-hidden />
                      {isBusy("open", doc.id) ? "Opening…" : "Open"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-11 text-destructive hover:text-destructive sm:h-8"
                      disabled={pending}
                      aria-busy={isBusy("delete", doc.id)}
                      aria-label={`Delete ${doc.label}`}
                      data-delete-trigger={doc.id}
                      onClick={() => {
                        setError(null);
                        if (toolsEnabled) setConfirming(doc.id);
                        else remove(doc);
                      }}
                    >
                      {isBusy("delete", doc.id) ? "Deleting…" : "Delete"}
                    </Button>
                  </div>
                )}
              </DirectoryListItem>
            );
          })}
        </DirectoryList>
      )}
    </section>
  );
}
