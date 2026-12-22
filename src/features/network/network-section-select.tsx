"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { ArrowLeft, ChevronDown, LoaderCircle } from "lucide-react";
import {
  navOptionLabel,
  networkHref,
  parseNetworkSection,
  type NetworkNavGroup,
  type NetworkSection,
} from "@/features/network/network-hub-model";

/**
 * Feature: messaging-network-hub
 * Phone and tablet list switcher: a back link to the overview and one native
 * select (the phone's own picker, large rows, no tabs running off screen).
 * Without JavaScript it is a plain GET form. Desktop uses the rail instead.
 */
export function NetworkSectionSelect({
  groups,
  current,
}: Readonly<{ groups: NetworkNavGroup[]; current: NetworkSection }>) {
  const router = useRouter();
  const id = useId();
  const [value, setValue] = useState<NetworkSection>(current);
  const [navigating, start] = useTransition();

  function go(next: NetworkSection) {
    setValue(next);
    start(() => router.push(networkHref(next)));
  }

  return (
    <form
      action="/network"
      method="get"
      className="mb-4 flex items-center gap-2 lg:hidden"
      onSubmit={(event) => {
        event.preventDefault();
        go(value);
      }}
    >
      <Link
        href="/network"
        aria-label="Network overview"
        className="grid size-11 shrink-0 place-items-center rounded-full border border-border bg-white text-foreground shadow-[var(--shadow-xs)] transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-[18px]" aria-hidden />
      </Link>
      <label htmlFor={id} className="sr-only">
        Show
      </label>
      <div className="relative min-w-0 flex-1">
        <select
          id={id}
          name="tab"
          value={value}
          aria-busy={navigating || undefined}
          onChange={(event) => go(parseNetworkSection(event.target.value))}
          className="h-11 w-full min-w-0 cursor-pointer appearance-none truncate rounded-full border border-border bg-white pl-4 pr-10 text-[15px] font-semibold text-foreground shadow-[var(--shadow-xs)] outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-ring"
        >
          {groups.map((group) =>
            group.label ? (
              <optgroup key={group.id} label={group.label}>
                {group.items.map((item) => (
                  <option key={item.section} value={item.section}>
                    {navOptionLabel(item)}
                  </option>
                ))}
              </optgroup>
            ) : (
              group.items.map((item) => (
                <option key={item.section} value={item.section}>
                  {navOptionLabel(item)}
                </option>
              ))
            ),
          )}
        </select>
        {navigating ? (
          <LoaderCircle
            className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground motion-reduce:animate-none"
            aria-hidden
          />
        ) : (
          <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        )}
      </div>
      <noscript>
        <button
          type="submit"
          className="inline-flex h-11 shrink-0 items-center rounded-full border border-border bg-white px-4 text-sm font-medium text-foreground"
        >
          Show
        </button>
      </noscript>
    </form>
  );
}
