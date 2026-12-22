"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Briefcase, Building2, Hammer, Menu, MessageCircle, Search, UserRound } from "lucide-react";
import { InitialsAvatar } from "@/components/identity/visuals";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSession } from "@/components/providers/session-provider";
import { useDictionary } from "@/components/providers/locale-provider";
import { Wordmark } from "@/components/brand/identiti-mark";
import { SkipLink } from "@/components/layout/page-nav";
import { TatvaAppsLauncher } from "@/components/layout/tatva-ecosystem-launcher";
import { CommandPalette } from "@/features/command/command-palette";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { signOut } from "@/lib/actions/network";
import { visibleTatvaEcosystemApps } from "@/lib/tatva-ops/ecosystem";
import { TATVA_DEV_APP_ORIGIN } from "@/lib/tatva-ops/stack";
import { cn } from "@/lib/utils";

export { Wordmark };

function NavLink({
  href,
  label,
  active,
}: Readonly<{ href: string; label: string; active: boolean }>) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "whitespace-nowrap rounded-full px-2.5 py-1.5 text-[12.5px] font-semibold tracking-[-0.015em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 xl:px-3 xl:text-[13px]",
        active
          ? "bg-secondary text-brand"
          : "text-foreground/65 hover:bg-white/70 hover:text-foreground",
      )}
    >
      {label}
    </Link>
  );
}

function notificationsLabel(label: string, unread: number) {
  return unread > 0 ? `${label}, ${unread} unread` : label;
}

export function GlobalHeader({ opsOrigin = TATVA_DEV_APP_ORIGIN }: Readonly<{ opsOrigin?: string }>) {
  const pathname = usePathname();
  const router = useRouter();
  const { profile, userId, isPlatformAdmin, unreadNotificationCount, unreadMessageCount } = useSession();
  const copy = useDictionary();
  const profileHref = profile
    ? profile.occupationMode === "blue_collar" || profile.occupationMode === "contractor"
      ? `/gig-workers/${profile.handle}`
      : `/professionals/${profile.handle}`
    : userId
      ? "/onboarding"
      : "/auth/sign-in";
  const profileActive = Boolean(
    profile &&
      (pathname === profileHref ||
        pathname === `/people/${profile.handle}` ||
        pathname === `/passport/${profile.handle}`),
  );

  const primary = [
    { href: "/service-brands", label: "Service brands" },
    { href: "/product-brands", label: "Product brands" },
    { href: "/professionals", label: "Professionals" },
    { href: "/gig-workers", label: "Gig workers" },
    { href: "/projects", label: "Projects" },
    { href: "/journals", label: "Site journals" },
    { href: "/careers", label: "Careers" },
    { href: "/forums", label: "Brand forum" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-white pt-[env(safe-area-inset-top)]">
      <div className="w-full">
        <div className="flex h-14 min-w-0 items-center gap-2.5 px-4 sm:gap-3.5 sm:px-6 lg:px-8">
          <Wordmark />
          <nav className="hidden min-w-0 flex-1 items-center gap-0.5 lg:flex" aria-label="Primary">
            {primary.map((item) => {
              const onOwnProfile =
                Boolean(profile) &&
                pathname === profileHref &&
                (item.href === "/gig-workers" || item.href === "/professionals");
              const active = pathname.startsWith(item.href) && !onOwnProfile;
              return <NavLink key={item.href} href={item.href} label={item.label} active={active} />;
            })}
            {isPlatformAdmin ? <NavLink href="/admin" label="Admin" active={pathname.startsWith("/admin")} /> : null}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-0.5 md:gap-1">
          <TatvaAppsLauncher opsOrigin={opsOrigin} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="hidden md:inline-flex lg:hidden">
                Explore
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>Network</DropdownMenuLabel>
              {primary.map((item) => (
                <DropdownMenuItem key={item.href} asChild>
                  <Link href={item.href}>{item.label}</Link>
                </DropdownMenuItem>
              ))}
              {isPlatformAdmin ? (
                <DropdownMenuItem asChild>
                  <Link href="/admin">Admin</Link>
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>

          <Link
            href="/search"
            className="grid size-11 place-items-center text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground md:size-9"
            aria-label={`${copy.search}. Press slash to open search, or Control K to jump.`}
          >
            <Search className="size-4" aria-hidden />
          </Link>
          {userId ? (
            <Link
              href="/messages"
              className="relative hidden size-9 place-items-center text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground md:grid"
              aria-label={unreadMessageCount > 0 ? `Messages, ${unreadMessageCount} unread` : "Messages"}
            >
              <MessageCircle className="size-4" aria-hidden />
              {unreadMessageCount > 0 ? (
                <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-brand" aria-hidden />
              ) : null}
            </Link>
          ) : null}
          <Link
            href="/notifications"
            className="relative grid size-11 place-items-center text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground md:size-9"
          >
            <Bell className="size-4" aria-hidden />
            {unreadNotificationCount > 0 ? (
              <span className="absolute right-2.5 top-2.5 size-1.5 rounded-full bg-brand md:right-1.5 md:top-1.5" aria-hidden />
            ) : null}
            {/* Named from content (not aria-label) so the unread count is announced too. */}
            <span className="sr-only">{notificationsLabel(copy.notifications, unreadNotificationCount)}</span>
          </Link>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="hidden md:inline-flex">
                Work
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>Opportunities</DropdownMenuLabel>
              <DropdownMenuItem asChild>
                <Link href="/careers">Careers</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/jobs">Jobs</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/gigs">Gigs</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/companies">Companies</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/services">Services</Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/companies/new">Create organisation</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/jobs/create">Post a job</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/gigs/create">Post a gig</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {userId && profile ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-current={profileActive ? "page" : undefined}
                  className="grid size-11 place-items-center rounded-full md:size-9"
                >
                  <span className="sr-only">Account menu</span>
                  <InitialsAvatar
                    initials={initialsFromName(profile.fullName)}
                    hue={hueFromId(profile.id)}
                    size={28}
                    src={profile.avatarPath}
                  />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>{profile.fullName}</DropdownMenuLabel>
                <DropdownMenuItem asChild>
                  <Link href={profileHref}>View passport</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/passport">Edit passport</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/feed">Feed</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/messages">Messages</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/applications">{copy.applications}</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/reports">Reports you filed</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/saved">Saved</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/insights">Insights</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/network">Network</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/settings">Settings</Link>
                </DropdownMenuItem>
                {isPlatformAdmin ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link href="/admin">Operations</Link>
                    </DropdownMenuItem>
                  </>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    void signOut();
                    router.push("/");
                    router.refresh();
                  }}
                >
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button size="sm" className="ml-1 hit-area" asChild>
              <Link href="/auth/sign-in">Sign in</Link>
            </Button>
          )}
        </div>
        </div>
      </div>
    </header>
  );
}

export function MobileBottomNav({ opsOrigin = TATVA_DEV_APP_ORIGIN }: Readonly<{ opsOrigin?: string }>) {
  const pathname = usePathname();
  const { unreadMessageCount } = useSession();
  const tatvaApps = visibleTatvaEcosystemApps(opsOrigin).filter((app) => app.href);
  const items = [
    { href: "/", label: "Discover", icon: Building2, match: (path: string) => path === "/" },
    {
      href: "/professionals",
      label: "People",
      icon: UserRound,
      match: (path: string) => path.startsWith("/professionals") || path.startsWith("/gig-workers") || path.startsWith("/people"),
    },
    {
      href: "/careers",
      label: "Careers",
      icon: Briefcase,
      match: (path: string) => path.startsWith("/careers") || path.startsWith("/jobs") || path.startsWith("/gigs"),
    },
    {
      href: "/projects",
      label: "Proof",
      icon: Hammer,
      match: (path: string) => path.startsWith("/projects") || path.startsWith("/journals"),
    },
    { href: "/messages", label: "Inbox", icon: MessageCircle, match: (path: string) => path.startsWith("/messages") },
  ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-white/92 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_32px_rgba(15,23,42,0.06)] backdrop-blur-md md:hidden"
      aria-label="Mobile"
    >
      <ul className="grid grid-cols-6">
        {items.map((item) => {
          const active = item.match(pathname);
          return (
            <li key={item.label}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  active && "text-foreground",
                )}
              >
                <item.icon className={cn("size-5", active && "text-brand")} aria-hidden />
                {item.href === "/messages" && unreadMessageCount > 0 ? (
                  <span className="absolute right-[30%] top-2 size-1.5 rounded-full bg-brand" aria-hidden />
                ) : null}
                <span className={cn(active && "font-semibold")}>{item.label}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <Menu className="size-5" aria-hidden />
                More
                <span className="sr-only"> navigation</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" collisionPadding={8} className="mb-2 w-52">
              <DropdownMenuLabel>Explore</DropdownMenuLabel>
              <DropdownMenuItem asChild>
                <Link href="/service-brands">Service brands</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/product-brands">Product brands</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/companies">Companies</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/journals">Site journals</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/forums">Brand forum</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/feed">Feed</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/search">Search</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/notifications">Notifications</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/settings">Settings</Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Tatva apps</DropdownMenuLabel>
              {tatvaApps.map((app) => (
                <DropdownMenuItem key={app.id} asChild>
                  <a href={app.href} target="_blank" rel="noopener noreferrer">
                    {app.name}
                    {app.soon ? " · Soon" : ""}
                  </a>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </li>
      </ul>
    </nav>
  );
}

export function DesktopSidebar({ children }: Readonly<{ children: React.ReactNode }>) {
  return <aside className="hidden space-y-3 lg:block">{children}</aside>;
}

const FOOTER_LINKS: [string, string][] = [
  ["/professionals", "Professionals"],
  ["/gig-workers", "Gig workers"],
  ["/service-brands", "Service brands"],
  ["/projects", "Projects"],
  ["/journals", "Journals"],
  ["/careers", "Careers"],
  ["/forums", "Forum"],
];

function SiteFooter({ opsOrigin }: Readonly<{ opsOrigin: string }>) {
  const tatvaApps = visibleTatvaEcosystemApps(opsOrigin).filter((app) => app.href);
  return (
    <footer className="mt-8 border-t border-border bg-white">
      <div className="flex w-full flex-col gap-4 px-4 py-6 sm:flex-row sm:items-end sm:justify-between sm:px-6 sm:py-7 lg:px-8">
        <div>
          <p className="font-display text-lg tracking-[-0.03em] text-foreground">Tatva IDENTITI</p>
          <p className="mt-1 max-w-sm text-sm leading-6 text-muted-foreground">
            Professional identity and labelled proof for the built world.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-4 gap-y-2">
          {FOOTER_LINKS.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className="inline-flex min-h-11 items-center text-sm font-medium text-foreground/75 hover:text-brand sm:min-h-0"
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
      <nav
        aria-label="Tatva apps"
        className="flex w-full flex-wrap gap-x-4 gap-y-2 border-t border-border px-4 py-4 sm:px-6 lg:px-8"
      >
        {tatvaApps.map((app) => (
          <a
            key={app.id}
            href={app.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-sm font-medium text-foreground/75 hover:text-brand sm:min-h-0"
          >
            {app.name}
          </a>
        ))}
      </nav>
    </footer>
  );
}

export function AppShell({
  children,
  bleed = false,
  opsOrigin = TATVA_DEV_APP_ORIGIN,
  ad,
}: Readonly<{ children: React.ReactNode; bleed?: boolean; opsOrigin?: string; ad?: React.ReactNode }>) {
  const copy = useDictionary();
  return (
    <div className="min-h-dvh pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
      <SkipLink label={copy.skip} />
      <GlobalHeader opsOrigin={opsOrigin} />
      <CommandPalette />
      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          "min-w-0 focus:outline-none motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300",
          bleed ? "w-full" : "w-full px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7",
        )}
      >
        {children}
        {ad ? <div className={cn(!bleed && "mt-8")}>{ad}</div> : null}
      </main>
      {bleed ? null : <SiteFooter opsOrigin={opsOrigin} />}
      <MobileBottomNav opsOrigin={opsOrigin} />
    </div>
  );
}
