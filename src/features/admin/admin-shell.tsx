"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { Wordmark } from "@/components/brand/identiti-mark";
import { SkipLink } from "@/components/layout/page-nav";
import { Button } from "@/components/ui/button";
import { InitialsAvatar } from "@/components/identity/visuals";
import { AdminJumpPalette } from "@/features/admin/admin-jump-palette";
import type { AdminJumpChoices } from "@/features/admin/admin-jump";
import { ADMIN_NAV } from "@/lib/admin/nav";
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
      {ADMIN_NAV.map((item) => {
        const active = isActive(pathname, item.href);
        const count = navBadgeCount(item.href, badges);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "block px-3 py-2 text-sm text-white/70 hover:bg-white/10 hover:text-white",
              active && "bg-white/10 text-white",
            )}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="font-medium">{item.label}</span>
              {count > 0 ? (
                <span className="rounded-full bg-[#2437d4] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
                  {count > 99 ? "99+" : count}
                </span>
              ) : null}
            </span>
            <span className="mt-0.5 block text-[11px] text-white/45">{item.description}</span>
          </Link>
        );
      })}
    </>
  );
}

const AUDIT_NOTE = "Operator actions are audited. Hire, Quote and Vertex work history stay out of this console.";

/**
 * Below the lg breakpoint the sidebar collapses into a "Menu" button that
 * opens the same navigation in a left-hand drawer (Radix dialog: focus trap,
 * Escape to close, focus returns to the button), so tables keep the full
 * width of the screen.
 */
function AdminMobileMenu({
  pathname,
  badges,
}: Readonly<{ pathname: string; badges?: AdminQueueBadges }>) {
  const [open, setOpen] = useState(false);
  const current = ADMIN_NAV.find((item) => isActive(pathname, item.href));
  const pending =
    (badges?.verifications ?? 0) +
    (badges?.journals ?? 0) +
    (badges?.moderation ?? 0) +
    (badges?.contacts ?? 0);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger asChild>
        <Button type="button" variant="outline" size="sm" className="lg:hidden" aria-label="Open operations menu">
          <Menu aria-hidden="true" />
          <span>{current?.label ?? "Menu"}</span>
          {pending > 0 ? (
            <span className="rounded-full bg-[#2437d4] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
              {pending > 99 ? "99+" : pending}
            </span>
          ) : null}
        </Button>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 lg:hidden" />
        <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 flex w-[min(20rem,85vw)] flex-col bg-[#111a42] text-white shadow-md outline-none lg:hidden">
          <div className="flex items-start justify-between border-b border-white/10 px-4 py-4">
            <div>
              <DialogPrimitive.Title className="type-micro text-white/50">Control room</DialogPrimitive.Title>
              <p className="mt-1 text-sm font-semibold tracking-[0.12em]">IDENTITI</p>
            </div>
            <DialogPrimitive.Close className="rounded-md p-1 text-white/70 hover:bg-white/10 hover:text-white">
              <X className="size-4" aria-hidden="true" />
              <span className="sr-only">Close menu</span>
            </DialogPrimitive.Close>
          </div>
          <DialogPrimitive.Description className="sr-only">Operations sections</DialogPrimitive.Description>
          <nav className="flex-1 space-y-0.5 overflow-y-auto p-3" aria-label="Operations">
            <AdminNavLinks pathname={pathname} badges={badges} onNavigate={() => setOpen(false)} />
          </nav>
          <div className="border-t border-white/10 p-4 text-xs text-white/45">{AUDIT_NOTE}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function AdminShell({
  profile,
  choices,
  badges,
  children,
}: Readonly<{
  profile: PublicProfile;
  choices: AdminJumpChoices;
  badges?: AdminQueueBadges;
  children: ReactNode;
}>) {
  const pathname = usePathname();
  return (
    <div className="min-h-screen bg-background">
      <SkipLink label="Skip to operations content" />
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 border-r border-white/10 bg-[#111a42] text-white lg:flex lg:flex-col">
          <div className="border-b border-white/10 px-4 py-4">
            <p className="type-micro text-white/50">Control room</p>
            <p className="mt-1 text-sm font-semibold tracking-[0.12em]">IDENTITI</p>
          </div>
          <nav className="flex-1 space-y-0.5 p-3" aria-label="Operations">
            <AdminNavLinks pathname={pathname} badges={badges} />
          </nav>
          <div className="border-t border-white/10 p-4 text-xs text-white/45">{AUDIT_NOTE}</div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-white px-4">
            <AdminMobileMenu pathname={pathname} badges={badges} />
            <div className="hidden sm:block lg:hidden">
              <Wordmark compact />
            </div>
            <p className="hidden text-sm font-medium text-muted-foreground lg:block">Platform operations</p>
            <div className="ml-auto flex items-center gap-3">
              <AdminJumpPalette choices={choices} />
              <Link href="/feed" className="text-sm font-medium text-brand hover:underline">
                Back to network
              </Link>
              <div className="flex items-center gap-2">
                <InitialsAvatar initials={initialsFromName(profile.fullName)} hue={hueFromId(profile.id)} size={28} src={profile.avatarPath} />
                <span className="hidden text-sm sm:inline">{profile.fullName}</span>
              </div>
            </div>
          </header>
          <main id="main-content" className="min-w-0 flex-1 px-4 py-6 md:px-8">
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
      <p className="type-micro text-brand">Control room</p>
      <h1 className="mt-2 type-page">Operations console</h1>
      {unconfigured ? (
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          The operations console needs a service-role key on the server. It is not a public directory.
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            This console is only for named platform operators. It is not a public directory and it does not bypass
            Vertex. Ask an existing operator to grant your handle from Settings.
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
