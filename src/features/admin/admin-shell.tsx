"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ArrowLeft, Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { Wordmark } from "@/components/brand/identiti-mark";
import { SkipLink } from "@/components/layout/page-nav";
import { TatvaAppsLauncher, useTatvaAppLinks } from "@/components/layout/tatva-ecosystem-launcher";
import { Button } from "@/components/ui/button";
import { InitialsAvatar } from "@/components/identity/visuals";
import { AdminJumpPalette } from "@/features/admin/admin-jump-palette";
import type { AdminJumpChoices } from "@/features/admin/admin-jump";
import { ADMIN_NAV, ADMIN_NAV_GROUPS } from "@/lib/admin/nav";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";
import type { PublicProfile } from "@/lib/types/identity";

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

export type AdminQueueBadges = {
  verifications?: number;
  journals?: number;
  moderation?: number;
  contacts?: number;
};

function navBadgeCount(href: string, badges?: AdminQueueBadges) {
  if (!badges) return 0;
  if (href === "/admin/verifications") return badges.verifications ?? 0;
  if (href === "/admin/site-journals") return badges.journals ?? 0;
  if (href === "/admin/moderation") return badges.moderation ?? 0;
  if (href === "/admin/contacts") return badges.contacts ?? 0;
  return 0;
}

function AdminNavLinks({
  pathname,
  onNavigate,
  badges,
}: Readonly<{ pathname: string; onNavigate?: () => void; badges?: AdminQueueBadges }>) {
  return (
    <>
      {ADMIN_NAV_GROUPS.map((group) => (
        <div key={group.id} className={group.label ? "mt-3 first:mt-0" : undefined}>
          {group.label ? (
            <p className="px-3 pb-1 pt-1 text-[10px] font-semibold tracking-[0.14em] text-ops-rail-faint uppercase">{group.label}</p>
          ) : null}
          {group.items.map((item) => {
            const active = isActive(pathname, item.href);
            const count = navBadgeCount(item.href, badges);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "block rounded-xl px-3 py-2 text-sm text-ops-rail-fg/70 hover:bg-white/10 hover:text-ops-rail-fg",
                  active && "bg-white/10 text-ops-rail-fg shadow-[inset_3px_0_0_#4f63ff]",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-medium leading-snug">{item.label}</span>
                  {count > 0 ? (
                    <span className="rounded-md bg-ops-accent px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-ops-rail-fg">
                      {count > 99 ? "99+" : count}
                    </span>
                  ) : null}
                </span>
                <span className="mt-0.5 block text-[11px] leading-snug text-ops-rail-faint">{item.description}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </>
  );
}

const AUDIT_NOTE = "Operator actions are audited. This console does not run Vertex Hire, Quote, or work history.";

/**
 * The other Tatva apps, on the rail above the audit note. Nothing while the Tatva apps launcher
 * switch is off; Ops opens this deployment's TatvaOps stack.
 */
function RailTatvaApps({ opsOrigin }: Readonly<{ opsOrigin: string }>) {
  const tatvaApps = useTatvaAppLinks(opsOrigin);
  if (tatvaApps.length === 0) return null;
  return (
    <div className="mb-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ops-rail-faint">Tatva apps</p>
      <ul className="mt-2 grid grid-cols-2 gap-1">
        {tatvaApps.map((app) => (
          <li key={app.id}>
            <a
              href={app.href}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-lg px-2 py-1.5 text-sm text-ops-rail-fg/80 hover:bg-white/10 hover:text-ops-rail-fg"
            >
              {app.name}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Below the lg breakpoint the sidebar collapses into a "Menu" button that
 * opens the same navigation in a left-hand drawer (Radix dialog: focus trap,
 * Escape to close, focus returns to the button), so tables keep the full
 * width of the screen.
 */
function AdminMobileMenu({
  pathname,
  badges,
  opsOrigin,
}: Readonly<{ pathname: string; badges?: AdminQueueBadges; opsOrigin: string }>) {
  const [open, setOpen] = useState(false);
  const current = ADMIN_NAV.find((item) => isActive(pathname, item.href));
  const label = current?.label ?? "Menu";
  const pending =
    (badges?.verifications ?? 0) +
    (badges?.journals ?? 0) +
    (badges?.moderation ?? 0) +
    (badges?.contacts ?? 0);
  // The total covers every queue, so it marks the menu icon, not the page name (where it read
  // as this page's count). The name starts with the visible page name and says the number.
  const needsAction = pending > 0 ? `, ${pending} ${pending === 1 ? "item needs" : "items need"} action` : "";
  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-w-0 lg:hidden"
          aria-label={`${label}: open operations menu${needsAction}`}
        >
          <span className="relative flex shrink-0">
            <Menu aria-hidden="true" />
            {pending > 0 ? (
              // Forced colors (Windows High Contrast) paint the accent as Canvas and drop the ring; CanvasText keeps the dot.
              <span
                aria-hidden="true"
                className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-ops-accent ring-2 ring-white forced-colors:bg-[CanvasText]"
              />
            ) : null}
          </span>
          <span className="min-w-0 max-w-[9rem] truncate">{label}</span>
        </Button>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 lg:hidden" />
        <DialogPrimitive.Content className="ops-rail fixed inset-y-0 left-0 z-50 flex w-[min(20rem,85vw)] flex-col shadow-md outline-none lg:hidden">
          <div className="flex items-start justify-between border-b border-ops-rail-border px-4 py-4">
            <div>
              <DialogPrimitive.Title className="type-micro text-ops-rail-muted">Operations</DialogPrimitive.Title>
              <p className="mt-1 text-sm font-semibold tracking-[0.12em] text-ops-rail-fg">IDENTITI</p>
            </div>
            <DialogPrimitive.Close className="rounded-md p-1 text-ops-rail-fg/70 hover:bg-white/10 hover:text-ops-rail-fg">
              <X className="size-4" aria-hidden="true" />
              <span className="sr-only">Close menu</span>
            </DialogPrimitive.Close>
          </div>
          <DialogPrimitive.Description className="sr-only">Operations sections</DialogPrimitive.Description>
          <nav className="flex-1 space-y-0.5 overflow-y-auto p-3" aria-label="Operations">
            <AdminNavLinks pathname={pathname} badges={badges} onNavigate={() => setOpen(false)} />
          </nav>
          <div className="border-t border-ops-rail-border p-4">
            {/* On phones the top bar has no room for this link, so the menu carries it. */}
            <Link
              href="/feed"
              onClick={() => setOpen(false)}
              className="mb-3 flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-medium text-ops-rail-fg hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to network
            </Link>
            <RailTatvaApps opsOrigin={opsOrigin} />
            <p className="text-xs text-ops-rail-muted">{AUDIT_NOTE}</p>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function AdminShell({
  profile,
  choices,
  badges,
  opsOrigin,
  ad,
  children,
}: Readonly<{
  profile: PublicProfile;
  choices: AdminJumpChoices;
  badges?: AdminQueueBadges;
  /** currentTatvaOpsAppOrigin() on the server, for the Tatva apps links. */
  opsOrigin: string;
  /** A TatvaOps ad strip (the layout passes it only while the ads switch is on). */
  ad?: ReactNode;
  children: ReactNode;
}>) {
  const pathname = usePathname();
  const current = ADMIN_NAV.find((item) => isActive(pathname, item.href));
  return (
    <div className="min-h-screen bg-[#f4f6f8]">
      <SkipLink label="Skip to operations content" />
      <div className="flex min-h-screen">
        <aside className="ops-rail hidden w-72 shrink-0 border-r border-ops-rail-border lg:flex lg:flex-col">
          <div className="border-b border-ops-rail-border px-5 py-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-ops-rail-muted">Tatva</p>
            <p className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] text-ops-rail-fg">IDENTITI</p>
            <p className="mt-1 text-xs text-ops-rail-faint">Operations</p>
          </div>
          <nav className="flex-1 space-y-0.5 overflow-y-auto p-3" aria-label="Operations">
            <AdminNavLinks pathname={pathname} badges={badges} />
          </nav>
          <div className="border-t border-ops-rail-border p-4">
            <RailTatvaApps opsOrigin={opsOrigin} />
            <p className="text-xs text-ops-rail-muted">{AUDIT_NOTE}</p>
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border/80 bg-white/90 px-4 backdrop-blur-md sm:px-6">
            <AdminMobileMenu pathname={pathname} badges={badges} opsOrigin={opsOrigin} />
            <div className="hidden sm:block lg:hidden">
              <Wordmark compact />
            </div>
            <div className="hidden min-w-0 lg:block">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Operations</p>
              <p className="truncate text-sm font-semibold text-foreground">{current?.label ?? "Operations"}</p>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
              <TatvaAppsLauncher opsOrigin={opsOrigin} tone="admin" />
              <AdminJumpPalette choices={choices} />
              <Link href="/feed" className="hidden text-sm font-medium text-ops-link hover:underline sm:inline">
                Back to network
              </Link>
              <div className="flex items-center gap-2">
                <InitialsAvatar initials={initialsFromName(profile.fullName)} hue={hueFromId(profile.id)} size={28} src={profile.avatarPath} />
                <span className="hidden text-sm sm:inline">{profile.fullName}</span>
              </div>
            </div>
          </header>
          <main id="main-content" className="min-w-0 flex-1 px-4 py-5 md:px-6 lg:px-8">
            {ad && pathname !== "/admin" ? <div className="mb-5">{ad}</div> : null}
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}

export function AdminDenied({ message, profileId }: { message?: string | null; profileId?: string | null }) {
  const unconfigured = message === "Admin database access is not configured.";
  return (
    <main id="main" className="mx-auto max-w-lg px-4 py-24">
      <p className="type-micro text-brand">Operations</p>
      <h1 className="mt-2 type-page">Operations console</h1>
      {unconfigured ? (
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          The operations console needs a service-role key on the server. It is not a public directory.
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            This console is only for named platform operators. It is not a public directory. Ask an existing operator
            to grant your handle from Settings.
          </p>
          {profileId ? (
            <div className="mt-5 rounded-lg border border-border bg-card p-4">
              <p className="text-sm font-medium">Setting up the first operator?</p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Add this profile ID to <code className="font-mono text-[0.8125rem]">PLATFORM_ADMIN_USER_IDS</code> in
                the deployment environment, redeploy, then open this page again.
              </p>
              <p className="mt-3 break-all rounded-md bg-muted px-3 py-2 font-mono text-[0.8125rem]">{profileId}</p>
            </div>
          ) : null}
        </>
      )}
      <Link href="/feed" className="mt-6 inline-block text-sm font-medium text-brand hover:underline">
        Return to the network
      </Link>
    </main>
  );
}
