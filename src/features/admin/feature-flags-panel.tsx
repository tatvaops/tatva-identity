"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { toast } from "sonner";
import { ChevronRight, ExternalLink, Search, ShieldAlert, ToggleLeft, ToggleRight, TriangleAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { AdminStat, adminDate } from "@/features/admin/admin-chrome";
import { adminSetFeatureAreaEnabled, adminSetFeatureEnabled } from "@/lib/admin/feature-flag-actions";
import type { AdminFeatureRow } from "@/lib/admin/feature-flag-data";
import { cn } from "@/lib/utils";

type Filter = "all" | "on" | "off";

const switchId = (key: string) => `feature-switch-${key}`;

/** Back to the row's switch after its confirmation closes, so keyboard and screen-reader users keep their place. */
function focusSwitch(key: string) {
  document.getElementById(switchId(key))?.focus();
}

/**
 * The address hash, so a link such as /admin/features#area-settings (from
 * Settings) opens that area. The server has no hash; the browser's value
 * arrives right after hydration, and again on every hash change.
 */
function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}
const readHash = () => window.location.hash;
const serverHash = () => "";

function FeatureSwitch({
  id,
  checked,
  disabled,
  label,
  onChange,
}: {
  id?: string;
  checked: boolean;
  disabled: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "relative h-6 w-11 rounded-full transition-colors duration-200 motion-reduce:transition-none",
          checked ? "bg-brand" : "bg-border-strong",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-sm transition-transform duration-200 motion-reduce:transition-none",
            checked && "translate-x-5",
          )}
        />
      </span>
    </button>
  );
}

export function FeatureFlagsPanel({
  installed,
  error,
  areas,
  features: initial,
}: {
  installed: boolean;
  error: string | null;
  areas: ReadonlyArray<{ id: string; label: string }>;
  features: AdminFeatureRow[];
}) {
  const [features, setFeatures] = useState(initial);
  const [synced, setSynced] = useState(initial);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [area, setArea] = useState<string>("all");
  const [pending, startTransition] = useTransition();
  /** A sensitive switch waiting for the operator to confirm the change. */
  const [confirming, setConfirming] = useState<{ key: string; next: boolean } | null>(null);
  /** Areas the operator opened or closed by hand. Each new search, On / Off filter or area pick clears them. */
  const [openedByHand, setOpenedByHand] = useState<Readonly<Record<string, boolean>>>({});
  const hash = useSyncExternalStore(subscribeToHash, readHash, serverHash);
  const deferredQuery = useDeferredValue(query);
  // Areas start closed, so the page lists eight headers, not every switch. A search, the On / Off
  // filter or the area select opens every area with a match, and a link to #area-… opens its area.
  const narrowed = deferredQuery.trim() !== "" || filter !== "all" || area !== "all";
  const isOpen = (id: string) => openedByHand[id] ?? (narrowed || hash === `#area-${id}`);

  // Every saved change revalidates this page, so fresh rows (with the real time and
  // operator name) arrive as new props. Adopt them once no change is in flight; until
  // then the optimistic copy stays on screen.
  if (initial !== synced && !pending) {
    setSynced(initial);
    setFeatures(initial);
  }

  const onCount = features.filter((feature) => feature.enabled).length;
  const offCount = features.length - onCount;

  const visible = useMemo(() => {
    const needle = deferredQuery.trim().toLowerCase();
    return features.filter((feature) => {
      if (filter === "on" && !feature.enabled) return false;
      if (filter === "off" && feature.enabled) return false;
      if (area !== "all" && feature.area !== area) return false;
      if (!needle) return true;
      return [feature.label, feature.description, feature.key, feature.surface].some((text) => text.toLowerCase().includes(needle));
    });
  }, [features, deferredQuery, filter, area]);

  const readOnly = !installed || Boolean(error);

  function apply(
    keys: readonly string[],
    enabled: boolean,
    run: () => Promise<{ ok: boolean; error?: string }>,
    label: string,
    /** The switch is overridden on this deployment: say the save changed nothing for visitors. */
    overridden = false,
  ) {
    const before = features;
    // The previous operator's name must not sit beside the new time: no name until the server rows arrive.
    setFeatures((rows) =>
      rows.map((row) => (keys.includes(row.key) ? { ...row, enabled, updatedAt: new Date().toISOString(), updatedBy: null } : row)),
    );
    startTransition(async () => {
      const result = await run();
      if (!result.ok) {
        setFeatures(before);
        toast.error(result.error ?? "Could not save that change.");
        return;
      }
      if (overridden) {
        toast.warning(`${label} saved as ${enabled ? "on" : "off"}, but it has no effect right now. See the note on its row.`);
        return;
      }
      toast.success(`${label} ${enabled ? "switched on" : "switched off"}.`);
    });
  }

  function toggle(feature: AdminFeatureRow, enabled: boolean) {
    // A sensitive switch only ever opens its confirmation, however often it is tapped: a
    // double-click or a second tap must not count as the "Yes". Only confirmSensitive applies it.
    if (feature.sensitive) {
      setConfirming({ key: feature.key, next: enabled });
      return;
    }
    setConfirming(null);
    apply([feature.key], enabled, () => adminSetFeatureEnabled(feature.key, enabled), feature.label, Boolean(feature.override));
  }

  function confirmSensitive(feature: AdminFeatureRow) {
    if (!confirming || confirming.key !== feature.key) return;
    const { next } = confirming;
    setConfirming(null);
    focusSwitch(feature.key);
    apply([feature.key], next, () => adminSetFeatureEnabled(feature.key, next), feature.label, Boolean(feature.override));
  }

  function cancelSensitive(key: string) {
    setConfirming(null);
    focusSwitch(key);
  }

  function toggleArea(areaId: string, areaLabel: string, enabled: boolean) {
    // Sensitive switches (such as sign-in) are never part of a bulk change; the server action skips them too.
    const keys = features.filter((feature) => feature.area === areaId && !feature.sensitive).map((feature) => feature.key);
    apply(keys, enabled, () => adminSetFeatureAreaEnabled(areaId, enabled), `Every ${areaLabel.toLowerCase()} feature`);
  }

  return (
    <div className="space-y-5">
      {!installed ? (
        <div role="status" className="rounded-md border border-warning/30 bg-warning/5 px-4 py-3 text-sm">
          <p className="font-semibold text-ink">Switches are not installed on this database yet</p>
          <p className="mt-0.5 text-muted-foreground">
            Every feature below shows its default state. Apply <code className="font-mono text-xs">supabase/migrations/20261214200000_platform_feature_flags.sql</code>{" "}
            to control them from here.
          </p>
        </div>
      ) : null}
      {error ? (
        <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          Could not read the switches: {error}. Every feature is on its default state, shown below.
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <AdminStat label="Features" value={features.length} hint={`${areas.length} areas`} />
        <AdminStat label="On" value={onCount} tone="ok" />
        <AdminStat label="Off" value={offCount} tone={offCount > 0 ? "warn" : "default"} />
        <AdminStat label="Saved switches" value={features.filter((feature) => feature.updatedAt).length} hint="Rows an operator has set" />
      </div>

      <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search features</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(event) => {
              const next = event.target.value;
              // A new search opens every area with a match, including one opened and closed by hand before.
              if (next.trim() !== query.trim()) setOpenedByHand({});
              setQuery(next);
            }}
            placeholder="Search by name, key or page"
            className="h-11 pl-9 text-base sm:text-sm"
          />
        </label>
        <div role="group" aria-label="Show" className="flex gap-1">
          {(["all", "on", "off"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => {
                if (value !== filter) setOpenedByHand({});
                setFilter(value);
              }}
              className={cn(
                "h-11 rounded-full border px-4 text-sm font-medium capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                filter === value ? "border-ink bg-ink text-white" : "border-border bg-white text-text-secondary hover:border-border-strong",
              )}
            >
              {value}
            </button>
          ))}
        </div>
        <label className="sm:w-56">
          <span className="sr-only">Area</span>
          <select
            value={area}
            onChange={(event) => {
              setOpenedByHand({});
              setArea(event.target.value);
            }}
            className="h-11 w-full rounded-md border border-input bg-white px-3 text-base sm:text-sm"
          >
            <option value="all">All areas</option>
            {areas.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="sr-only" aria-live="polite">
        {visible.length === 1 ? "1 feature matches" : `${visible.length} features match`}
      </p>

      {areas.map((group) => {
        const rows = visible.filter((feature) => feature.area === group.id);
        if (rows.length === 0) return null;
        const all = features.filter((feature) => feature.area === group.id);
        const bulk = all.filter((feature) => !feature.sensitive);
        const allOn = bulk.every((feature) => feature.enabled);
        const allOff = bulk.every((feature) => !feature.enabled);
        // The header note names the sensitive switches All on / All off skip: they are not all about sign-in.
        const heldBack = all.filter((feature) => feature.sensitive).map((feature) => `“${feature.label}”`);
        const heldBackNames =
          heldBack.length > 1 ? `${heldBack.slice(0, -1).join(", ")} and ${heldBack.at(-1)}` : heldBack[0];
        const open = isOpen(group.id);
        const listId = `area-${group.id}-switches`;
        return (
          <section key={group.id} aria-labelledby={`area-${group.id}`} className="overflow-hidden rounded-md border border-border bg-surface">
            <header
              className={cn(
                "flex flex-wrap items-center justify-between gap-2 bg-surface-muted/40 px-4 py-1.5",
                open && "border-b border-border",
              )}
            >
              <div className="min-w-0">
                <h2 id={`area-${group.id}`} className="scroll-mt-24 text-sm font-semibold text-ink">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={listId}
                    onClick={() => setOpenedByHand((current) => ({ ...current, [group.id]: !open }))}
                    className="-mx-1 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ChevronRight
                      aria-hidden
                      className={cn(
                        "size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
                        open && "rotate-90",
                      )}
                    />
                    <span>
                      {group.label}
                      <span className="font-normal text-muted-foreground tabular-nums">
                        {" "}
                        · {all.filter((feature) => feature.enabled).length} of {all.length} on
                      </span>
                    </span>
                  </button>
                </h2>
                {heldBack.length > 0 ? (
                  <p className="pb-1 text-xs text-muted-foreground">All on / All off leave {heldBackNames} alone</p>
                ) : null}
              </div>
              <div className={cn("flex gap-1.5", bulk.length === 0 && "hidden")}>
                <button
                  type="button"
                  disabled={readOnly || pending || allOn}
                  onClick={() => toggleArea(group.id, group.label, true)}
                  className="inline-flex h-11 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-sm font-medium hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 sm:h-9 sm:px-3 sm:text-xs"
                >
                  <ToggleRight aria-hidden className="size-4" /> All on
                </button>
                <button
                  type="button"
                  disabled={readOnly || pending || allOff}
                  onClick={() => toggleArea(group.id, group.label, false)}
                  className="inline-flex h-11 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-sm font-medium hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 sm:h-9 sm:px-3 sm:text-xs"
                >
                  <ToggleLeft aria-hidden className="size-4" /> All off
                </button>
              </div>
            </header>
            <ul id={listId} hidden={!open} className="divide-y divide-border">
              {rows.map((feature) => (
                <li key={feature.key} className="flex items-start gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="text-sm font-semibold text-ink">{feature.label}</p>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-medium",
                          feature.enabled ? "bg-[#ecf8f3] text-success" : "bg-surface-muted text-muted-foreground",
                        )}
                      >
                        {feature.enabled ? "On" : "Off"}
                      </span>
                      {feature.sensitive ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning">
                          <ShieldAlert aria-hidden className="size-3" /> Changed one at a time
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-sm text-muted-foreground">{feature.description}</p>
                    {feature.override ? (
                      <p role="note" className="mt-2 flex items-start gap-2 rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-sm text-ink">
                        <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                        <span className="min-w-0 [overflow-wrap:anywhere]">{feature.override}</span>
                      </p>
                    ) : null}
                    {feature.sensitive && confirming?.key === feature.key ? (
                      <div
                        role="alertdialog"
                        aria-labelledby={`confirm-${feature.key}`}
                        aria-describedby={`confirm-${feature.key}-body`}
                        className="mt-2 rounded-md border border-warning/40 bg-warning/5 p-3 text-sm"
                        onKeyDown={(event) => {
                          if (event.key !== "Escape") return;
                          event.stopPropagation();
                          cancelSensitive(feature.key);
                        }}
                      >
                        <p id={`confirm-${feature.key}`} className="font-semibold text-ink">
                          Switch {feature.label.toLowerCase()} {confirming.next ? "on" : "off"}?
                        </p>
                        <p id={`confirm-${feature.key}-body`} className="mt-0.5 text-muted-foreground">
                          {feature.sensitive}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={readOnly || pending}
                            onClick={() => confirmSensitive(feature)}
                            className="inline-flex h-11 items-center rounded-full bg-ink px-4 text-sm font-semibold text-white hover:bg-ink/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 sm:h-9 sm:text-xs"
                          >
                            Yes, switch {confirming.next ? "on" : "off"}
                          </button>
                          {/* Focus starts on the safe choice: a held or repeated Enter cannot confirm the change. */}
                          <button
                            type="button"
                            autoFocus
                            onClick={() => cancelSensitive(feature.key)}
                            className="inline-flex h-11 items-center rounded-full border border-border bg-white px-4 text-sm font-medium hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-9 sm:text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : null}
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <code className="font-mono">{feature.key}</code>
                      <Link href={feature.surface} target="_blank" className="inline-flex items-center gap-1 font-medium text-ops-link hover:underline">
                        {feature.surface} <ExternalLink aria-hidden className="size-3" />
                      </Link>
                      {feature.updatedAt ? (
                        <span>
                          Changed {adminDate(feature.updatedAt)}
                          {feature.updatedBy ? ` by ${feature.updatedBy}` : ""}
                        </span>
                      ) : (
                        <span>Default ({feature.defaultEnabled === false ? "off" : "on"})</span>
                      )}
                    </p>
                  </div>
                  <FeatureSwitch
                    id={switchId(feature.key)}
                    checked={feature.enabled}
                    disabled={readOnly || pending}
                    label={`${feature.label}: ${feature.enabled ? "on" : "off"}`}
                    onChange={(next) => toggle(feature, next)}
                  />
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {visible.length === 0 ? (
        <div className="rounded-md border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
          {features.length === 0 ? "No switchable features are registered yet." : "No features match these filters."}
        </div>
      ) : null}
    </div>
  );
}
