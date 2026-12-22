"use client";

import { createContext, useContext, type ReactNode } from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { ArrowUpRight, Grip } from "lucide-react";
import { TATVA_APPS_LAUNCHER_FEATURE } from "@/components/layout/shell-nav";
import { useFeature } from "@/components/providers/feature-flags-provider";
import {
  TATVA_APPS_LABEL,
  TATVA_HOME_URL,
  visibleTatvaEcosystemApps,
  type TatvaEcosystemApp,
} from "@/lib/tatva-ops/ecosystem";
import { cn } from "@/lib/utils";

const NEW_TAB = { target: "_blank", rel: "noopener noreferrer" } as const;

/**
 * This deployment's TatvaOps web origin, from currentTatvaOpsAppOrigin() on the server (AppShell
 * provides it to the whole shell). The Ops link must follow the server's stack, so without an
 * origin no Tatva apps link renders at all, rather than a link to a default stack.
 */
const TatvaOpsOriginContext = createContext<string | null>(null);

export function TatvaOpsOriginProvider({
  value,
  children,
}: Readonly<{ value: string | null | undefined; children: ReactNode }>) {
  return <TatvaOpsOriginContext.Provider value={value ?? null}>{children}</TatvaOpsOriginContext.Provider>;
}

/** The origin passed in, else the shell's; null when there is neither. */
function useOpsOrigin(opsOrigin: string | null | undefined): string | null {
  const shellOrigin = useContext(TatvaOpsOriginContext);
  return opsOrigin ?? shellOrigin;
}

/**
 * The Tatva apps to list as links (IDENTITI, the current app, is left out), with Ops on this
 * deployment's TatvaOps stack. Empty while the Tatva apps launcher switch is off, and without an
 * origin (the one passed in, else the shell's).
 */
export function useTatvaAppLinks(opsOrigin?: string | null): readonly TatvaEcosystemApp[] {
  const enabled = useFeature(TATVA_APPS_LAUNCHER_FEATURE);
  const origin = useOpsOrigin(opsOrigin);
  if (!enabled || !origin) return [];
  return visibleTatvaEcosystemApps(origin).filter((app) => app.href);
}

function AppName({ app }: Readonly<{ app: TatvaEcosystemApp }>) {
  return (
    <span
      className="bg-clip-text text-[0.9375rem] font-bold leading-tight tracking-[-0.015em] text-transparent"
      style={{ backgroundImage: app.gradient }}
    >
      {app.name}
    </span>
  );
}

function AppTile({ app }: Readonly<{ app: TatvaEcosystemApp }>) {
  if (app.current || !app.href) {
    return (
      <div
        aria-current="true"
        className="flex min-h-14 items-center justify-between gap-3 rounded-xl bg-secondary px-3 py-2.5 ring-1 ring-inset ring-brand/15"
      >
        <span className="flex min-w-0 items-baseline gap-2">
          <AppName app={app} />
          <span className="truncate text-xs text-muted-foreground">{app.subtitle}</span>
        </span>
        <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-brand shadow-[var(--shadow-xs)]">
          You&apos;re here
        </span>
      </div>
    );
  }

  return (
    <a
      href={app.href}
      {...NEW_TAB}
      className="group relative flex min-h-[4.25rem] flex-col justify-center gap-1 rounded-xl px-3 py-2.5 transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex min-w-0 items-center gap-1.5 pr-4">
        <AppName app={app} />
        {app.soon ? (
          <span className="shrink-0 rounded-full bg-muted px-1.5 py-px text-[10px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
            Soon
          </span>
        ) : null}
      </span>
      <span className="block truncate text-xs text-muted-foreground">{app.subtitle}</span>
      <span className="sr-only"> (opens in a new tab)</span>
      <ArrowUpRight
        aria-hidden
        className="absolute right-2 top-2 size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      />
    </a>
  );
}

export function TatvaEcosystemPanel({ opsOrigin }: Readonly<{ opsOrigin: string }>) {
  const apps = visibleTatvaEcosystemApps(opsOrigin);
  const current = apps.find((app) => app.current);
  return (
    <div className="flex flex-col">
      <div className="flex items-baseline justify-between gap-3 border-b border-border px-5 pb-3 pt-4">
        <h2 className="font-display text-[1.0625rem] font-semibold tracking-tight text-foreground">Tatva Ecosystem</h2>
        <p className="text-xs font-medium text-muted-foreground">{apps.length} apps</p>
      </div>
      <ul className="grid grid-cols-2 gap-1 p-2.5 sm:grid-cols-3">
        {apps.map((app) => (
          <li key={app.id} className={cn("min-w-0", app.current && "col-span-full mt-1")}>
            <AppTile app={app} />
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between gap-3 border-t border-border bg-surface-muted/70 px-5 py-3">
        <p className="min-w-0 truncate text-xs text-muted-foreground">
          You&apos;re using <span className="font-semibold text-foreground">{current?.name ?? "IDENTITI"}</span>
        </p>
        <a
          href={TATVA_HOME_URL}
          {...NEW_TAB}
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-1 text-xs font-semibold text-brand hover:underline sm:min-h-8"
        >
          Manage apps <span aria-hidden>→</span>
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
    </div>
  );
}

/**
 * The Tatva apps button (9-dot grip) and its panel. Renders nothing while the Tatva apps
 * launcher switch is off (/admin/features), or without an origin (the one passed in, else the
 * shell's). The header tone matches the shell's round icon buttons.
 */
export function TatvaAppsLauncher({
  opsOrigin,
  tone = "header",
}: Readonly<{ opsOrigin?: string; tone?: "header" | "admin" }>) {
  const enabled = useFeature(TATVA_APPS_LAUNCHER_FEATURE);
  const origin = useOpsOrigin(opsOrigin);
  if (!enabled || !origin) return null;
  return (
    <PopoverPrimitive.Root>
      <PopoverPrimitive.Trigger asChild>
        <button
          type="button"
          aria-label={TATVA_APPS_LABEL}
          aria-haspopup="dialog"
          title="Tatva Ecosystem"
          className={cn(
            "grid shrink-0 place-items-center text-muted-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            tone === "admin"
              ? "size-9 rounded-lg hover:bg-surface-muted hover:text-foreground"
              : "size-11 rounded-full duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] hover:text-foreground data-[state=open]:text-foreground motion-reduce:transition-none md:size-9",
          )}
        >
          <Grip className={tone === "admin" ? "size-4" : "size-[18px]"} aria-hidden />
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 w-[min(28rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-border bg-white p-0 text-left shadow-[0_24px_64px_rgba(15,23,42,0.14)] outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <TatvaEcosystemPanel opsOrigin={origin} />
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
