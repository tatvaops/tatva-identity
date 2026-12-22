"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ADMIN_JUMP_GROUP_ORDER,
  buildAdminJumpBaseItems,
  buildAdminJumpRecordItems,
  buildAdminJumpSearchItems,
  filterAdminJumpItems,
  type AdminJumpChoices,
  type AdminJumpGroup,
  type AdminJumpItem,
} from "@/features/admin/admin-jump";
import { cn } from "@/lib/utils";

const GROUP_CAPS: Partial<Record<AdminJumpGroup, number>> = {
  People: 8,
  Organisations: 8,
  Projects: 6,
};

function shortcutLabel() {
  if (typeof navigator === "undefined") return "Ctrl K";
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform) || /Mac/i.test(navigator.userAgent)
    ? "⌘K"
    : "Ctrl K";
}

function subscribeShortcut() {
  return () => undefined;
}

export function AdminJumpPalette({ choices }: Readonly<{ choices: AdminJumpChoices }>) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const shortcut = useSyncExternalStore(subscribeShortcut, shortcutLabel, () => "Ctrl K");

  const baseItems = useMemo(() => buildAdminJumpBaseItems(), []);
  const recordItems = useMemo(() => buildAdminJumpRecordItems(choices), [choices]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      setOpen((value) => {
        const next = !value;
        if (!next) setQuery("");
        return next;
      });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const setPaletteOpen = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  };

  const groups = useMemo(() => {
    const matched = filterAdminJumpItems([...baseItems, ...recordItems], query);
    const searchItems = buildAdminJumpSearchItems(query);
    const byGroup = new Map<AdminJumpGroup, AdminJumpItem[]>();
    for (const item of [...searchItems, ...matched]) {
      const list = byGroup.get(item.group) ?? [];
      list.push(item);
      byGroup.set(item.group, list);
    }
    return ADMIN_JUMP_GROUP_ORDER.flatMap((group) => {
      const items = byGroup.get(group);
      if (!items?.length) return [];
      const cap = GROUP_CAPS[group];
      return [{ group, items: cap ? items.slice(0, cap) : items }];
    });
  }, [baseItems, recordItems, query]);

  const go = (href: string) => {
    setPaletteOpen(false);
    router.push(href);
    const hash = href.includes("#") ? href.slice(href.indexOf("#") + 1) : "";
    if (!hash || typeof document === "undefined") return;
    window.setTimeout(() => {
      document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="hidden gap-2 text-muted-foreground sm:inline-flex"
        onClick={() => setPaletteOpen(true)}
        aria-keyshortcuts="Control+K Meta+K"
      >
        <Search className="size-3.5" aria-hidden />
        <span>Jump</span>
        <kbd className="rounded border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
          {shortcut}
        </kbd>
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="sm:hidden"
        onClick={() => setPaletteOpen(true)}
        aria-label="Jump to a section or record"
      >
        <Search className="size-3.5" aria-hidden />
      </Button>
      <Command.Dialog
        open={open}
        onOpenChange={setPaletteOpen}
        label="Jump in operations"
        shouldFilter={false}
        loop
        overlayClassName="fixed inset-0 z-50 bg-black/40"
        contentClassName="fixed top-[12vh] left-1/2 z-50 w-[min(36rem,calc(100%-1.5rem))] -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-white shadow-lg outline-none"
      >
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <Command.Input
            value={query}
            onValueChange={setQuery}
            placeholder="Jump to a section, person, brand, or search…"
            className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <Command.List className="max-h-[min(22rem,50vh)] overflow-y-auto p-2">
          <Command.Empty className="px-3 py-8 text-center text-sm text-muted-foreground">
            Nothing matched. Try a handle, brand name, or section.
          </Command.Empty>
          {groups.map(({ group, items }) => (
            <Command.Group
              key={group}
              heading={group}
              className="mb-2 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-[0.08em] [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:uppercase"
            >
              {items.map((item) => (
                <Command.Item
                  key={item.id}
                  value={item.id}
                  onSelect={() => go(item.href)}
                  className={cn(
                    "flex cursor-pointer items-start justify-between gap-3 rounded-lg px-2 py-2 text-sm aria-selected:bg-surface-muted",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block font-medium text-foreground">{item.label}</span>
                    {item.hint ? (
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">{item.hint}</span>
                    ) : null}
                  </span>
                </Command.Item>
              ))}
            </Command.Group>
          ))}
        </Command.List>
        <p className="border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
          Sections, publish shortcuts, and records from the operator pickers. Free text also opens list search.
        </p>
      </Command.Dialog>
    </>
  );
}
