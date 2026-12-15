"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { commandSearchHref, filterCommands } from "@/lib/domain/command-palette";

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const matches = useMemo(() => filterCommands(query).slice(0, 8), [query]);
  const searchHref = commandSearchHref(query);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const meta = event.metaKey || event.ctrlKey;
      if (meta && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
        return;
      }
      if (event.key === "/" && !meta && !event.altKey && !isTypingTarget(event.target)) {
        event.preventDefault();
        router.push("/search");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  function go(href: string) {
    setOpen(false);
    setQuery("");
    router.push(href);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <DialogContent className="p-0 sm:max-w-lg">
        <DialogTitle className="sr-only">Jump to a page</DialogTitle>
        <DialogDescription className="sr-only">Search pages, or search the network.</DialogDescription>
        <form
          className="border-b border-border"
          onSubmit={(event) => {
            event.preventDefault();
            if (matches[0]) go(matches[0].href);
            else if (searchHref) go(searchHref);
          }}
        >
          <label className="flex items-center gap-2 px-3">
            <Search className="size-4 text-muted-foreground" aria-hidden />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Jump to jobs, messages, a person…"
              className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              aria-label="Jump to"
            />
          </label>
        </form>
        <ul className="max-h-80 overflow-y-auto p-2">
          {matches.map((item) => (
            <li key={item.href}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => go(item.href)}
              >
                <span className="font-medium text-foreground">{item.label}</span>
                <span className="text-xs text-muted-foreground">{item.group}</span>
              </button>
            </li>
          ))}
          {searchHref ? (
            <li>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => go(searchHref)}
              >
                <span className="font-medium text-foreground">Search “{query.trim()}”</span>
                <span className="text-xs text-muted-foreground">Network</span>
              </button>
            </li>
          ) : null}
          {matches.length === 0 && !searchHref ? (
            <li className="px-3 py-6 text-center text-sm text-muted-foreground">No page matches that.</li>
          ) : null}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
