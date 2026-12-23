"use client";

/**
 * The page shell around every network page, the home page and the root not-found page.
 *
 * With discovery-member-nav on (the default) it is the member shell in chrome-shell.tsx: a
 * member app (Home, Work, Inbox, Network, Me), a visitor site (Discover, People, Work, Sign in)
 * and one chrome mode per route (site, app, focus, immersive; see shell-nav.ts).
 * Switched off, it is the previous shell below.
 *
 * Both run the full width of the window. Both carry the Tatva apps button in the header and the
 * Tatva apps links (footer, phone menu) while discovery-tatva-apps-launcher is on, and the
 * TatvaOps ad the server passes, after the page, while discovery-tatvaops-ads is on.
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Bell, Briefcase, ChevronDown, Compass, FolderKanban, Menu, MessageCircle, Search, UserRound } from "lucide-react";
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
import { useFeature } from "@/components/providers/feature-flags-provider";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";
import { useDictionary } from "@/components/providers/locale-provider";
import { IDENTITI_TAGLINE, Wordmark } from "@/components/brand/identiti-mark";
import { ChromeShell } from "@/components/layout/chrome-shell";
import { SkipLink } from "@/components/layout/page-nav";
import { MEMBER_NAV_FEATURE, SINGLE_BOARD_FEATURE, TATVAOPS_ADS_FEATURE, showsShellAd } from "@/components/layout/shell-nav";
import { TatvaAppsLauncher, TatvaOpsOriginProvider, useTatvaAppLinks } from "@/components/layout/tatva-ecosystem-launcher";
import { CommandPalette } from "@/features/command/command-palette";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { signOut } from "@/lib/actions/network";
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
        "relative inline-flex h-14 items-center whitespace-nowrap px-2.5 text-[13.5px] tracking-[-0.01em] transition-colors duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        // Active page: ink label + a 2px brand rule sitting on the header hairline.
        "after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-t-full after:transition-colors after:duration-150",
        active
          ? "font-semibold text-foreground after:bg-brand"
          : "font-medium text-muted-foreground after:bg-transparent hover:text-foreground",
      )}
    >
      {label}
    </Link>
  );
}

function notificationsLabel(label: string, unread: number) {
  return unread > 0 ? `${label}, ${unread} unread` : label;
}

/** The previous header (discovery-member-nav off). `launcher` is the Tatva apps button. */
export function GlobalHeader({ launcher }: Readonly<{ launcher?: ReactNode }> = {}) {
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

  const hirePages = useFeature(SURFACE_FLAGS.hirePages);
  // One roles board: Careers is then the only roles entry in the Work menu.
  const singleBoard = useFeature(SINGLE_BOARD_FEATURE);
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
    <header className="sticky top-0 z-40 border-b border-border bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur-md supports-[backdrop-filter]:bg-white/80 max-lg:[html[data-immersive=chat]_&]:hidden">
      <div className="w-full">
        <div className="flex h-14 min-w-0 items-center gap-2.5 px-4 sm:gap-4 md:px-6 lg:px-8">
          <Wordmark />
          <nav className="hidden min-w-0 flex-1 items-center xl:flex" aria-label="Primary">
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
          {launcher}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="hidden h-9 gap-1 rounded-full px-3 text-[13px] md:inline-flex xl:hidden">
                Explore
                <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>Network</DropdownMenuLabel>
              {primary.map((item) => (
                <DropdownMenuItem key={item.href} asChild>
                  <Link href={item.href}>{item.label}</Link>
                </DropdownMenuItem>
              ))}
              {hirePages ? (
                <DropdownMenuItem asChild>
                  <Link href="/hire">Hire by trade and city</Link>
                </DropdownMenuItem>
              ) : null}
              {isPlatformAdmin ? (
                <DropdownMenuItem asChild>
                  <Link href="/admin">Admin</Link>
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>

          <Link
            href="/search"
            className="grid size-11 place-items-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] hover:text-foreground motion-reduce:transition-none md:size-9"
            aria-label={`${copy.search}. Press slash to open search, or Control K to jump.`}
          >
            <Search className="size-[18px]" aria-hidden />
          </Link>
          {userId ? (
            <Link
              href="/messages"
              className="relative hidden size-9 place-items-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] hover:text-foreground motion-reduce:transition-none md:grid"
              aria-label={unreadMessageCount > 0 ? `Messages, ${unreadMessageCount} unread` : "Messages"}
            >
              <MessageCircle className="size-[18px]" aria-hidden />
              {unreadMessageCount > 0 ? (
                <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-brand ring-2 ring-white" aria-hidden />
              ) : null}
            </Link>
          ) : null}
          <Link
            href="/notifications"
            className="relative grid size-11 place-items-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] hover:text-foreground motion-reduce:transition-none md:size-9"
          >
            <Bell className="size-[18px]" aria-hidden />
            {unreadNotificationCount > 0 ? (
              <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-brand ring-2 ring-white md:right-1.5 md:top-1.5" aria-hidden />
            ) : null}
            {/* Named from content (not aria-label) so the unread count is announced too. */}
            <span className="sr-only">{notificationsLabel(copy.notifications, unreadNotificationCount)}</span>
          </Link>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="hidden h-9 gap-1 rounded-full px-3 text-[13px] md:inline-flex">
                Work
                <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>Opportunities</DropdownMenuLabel>
              <DropdownMenuItem asChild>
                <Link href="/careers">Careers</Link>
              </DropdownMenuItem>
              {singleBoard ? null : (
                <DropdownMenuItem asChild>
                  <Link href="/jobs">Jobs</Link>
                </DropdownMenuItem>
              )}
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
            <Button size="sm" className="hit-area ml-1.5 h-9 px-3.5 text-[13px]" asChild>
              <Link href="/auth/sign-in">Sign in</Link>
            </Button>
          )}
        </div>
        </div>
      </div>
    </header>
  );
}

export function MobileBottomNav() {
  const pathname = usePathname();
  const { unreadMessageCount } = useSession();
  // Empty while the Tatva apps launcher switch is off; Ops follows this deployment's stack.
  const tatvaApps = useTatvaAppLinks();
  const items = [
    { href: "/", label: "Discover", icon: Compass, match: (path: string) => path === "/" },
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
      label: "Projects",
      icon: FolderKanban,
      match: (path: string) => path.startsWith("/projects") || path.startsWith("/journals"),
    },
    { href: "/messages", label: "Inbox", icon: MessageCircle, match: (path: string) => path.startsWith("/messages") },
  ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md supports-[backdrop-filter]:bg-white/85 md:hidden max-lg:[html[data-immersive=chat]_&]:hidden"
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
                  "relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[11px] font-medium leading-none tracking-[-0.005em] text-muted-foreground transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  // Active tab: brand icon + label and a short rule on the bar's top edge.
                  "before:absolute before:inset-x-[28%] before:top-0 before:h-0.5 before:rounded-b-full before:bg-transparent",
                  active && "text-brand before:bg-brand",
                )}
              >
                <item.icon className="size-[22px]" strokeWidth={active ? 2.1 : 1.75} aria-hidden />
                {item.href === "/messages" && unreadMessageCount > 0 ? (
                  <span className="absolute left-1/2 top-2 ml-1.5 size-2 rounded-full bg-brand ring-2 ring-white" aria-hidden />
                ) : null}
                <span className={cn("max-w-full truncate", active && "font-semibold")}>{item.label}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex w-full min-h-14 min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[11px] font-medium leading-none tracking-[-0.005em] text-muted-foreground transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-[state=open]:text-foreground"
              >
                <Menu className="size-[22px]" strokeWidth={1.75} aria-hidden />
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
              {tatvaApps.length > 0 ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Tatva apps</DropdownMenuLabel>
                  {tatvaApps.map((app) => (
                    <DropdownMenuItem key={app.id} asChild>
                      <a href={app.href} target="_blank" rel="noopener noreferrer">
                        {app.name}
                        {app.soon ? " · Soon" : ""}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </DropdownMenuItem>
                  ))}
                </>
              ) : null}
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
  ["/forums", "Brand forum"],
];

const FOOTER_LINK =
  "inline-flex min-h-11 min-w-11 items-center text-[13px] font-medium text-text-secondary transition-colors duration-150 hover:text-foreground sm:min-h-0 sm:min-w-0";

function SiteFooter() {
  const hirePages = useFeature(SURFACE_FLAGS.hirePages);
  const tatvaApps = useTatvaAppLinks();
  const links: [string, string][] = hirePages
    ? [...FOOTER_LINKS.slice(0, 2), ["/hire", "Hire by trade"], ...FOOTER_LINKS.slice(2)]
    : FOOTER_LINKS;
  return (
    <footer className="mt-6 border-t border-border bg-white sm:mt-10 max-lg:[html[data-immersive=chat]_&]:hidden">
      <div className="flex w-full flex-col gap-4 px-4 py-6 sm:flex-row sm:items-end sm:justify-between md:px-6 sm:py-8 lg:px-8">
        <div>
          <p className="font-display text-lg tracking-[-0.02em] text-foreground">Tatva IDENTITI</p>
          <p className="mt-1 max-w-sm text-pretty text-[13px] leading-5 text-muted-foreground">{IDENTITI_TAGLINE}</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-0 sm:gap-y-2">
          {links.map(([href, label]) => (
            <Link key={href} href={href} className={FOOTER_LINK}>
              {label}
            </Link>
          ))}
        </nav>
      </div>
      {tatvaApps.length > 0 ? (
        <nav
          aria-label="Tatva apps"
          className="flex w-full flex-wrap gap-x-5 gap-y-0 border-t border-border px-4 py-3 sm:gap-y-2 md:px-6 sm:py-4 lg:px-8"
        >
          {tatvaApps.map((app) => (
            <a key={app.id} href={app.href} target="_blank" rel="noopener noreferrer" className={cn(FOOTER_LINK, "gap-1.5")}>
              {app.name}
              {app.soon ? <span className="text-xs font-normal text-muted-foreground">Soon</span> : null}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ))}
        </nav>
      ) : null}
    </footer>
  );
}

export function AppShell({
  children,
  bleed = false,
  notice,
  opsOrigin,
  ad,
}: Readonly<{
  children: ReactNode;
  /** Full-bleed content (the home page): no page padding and no footer. */
  bleed?: boolean;
  /**
   * A member callout from the server (the (network) layout passes OnboardingBanner). The member
   * shell shows it above the page on the member's own pages only; the previous shell ignores it.
   */
  notice?: ReactNode;
  /**
   * This deployment's TatvaOps web origin: currentTatvaOpsAppOrigin() on the server. The Tatva
   * apps button and links need it; without it they are left out rather than linking a default
   * stack.
   */
  opsOrigin?: string;
  /** A TatvaOps ad from the server, after the page while the ads switch is on (see showsShellAd). */
  ad?: ReactNode;
}>) {
  const pathname = usePathname();
  const memberNav = useFeature(MEMBER_NAV_FEATURE);
  const adsOn = useFeature(TATVAOPS_ADS_FEATURE);
  // First on the right of the header. It renders nothing while its switch is off.
  const launcher = opsOrigin ? <TatvaAppsLauncher opsOrigin={opsOrigin} /> : null;
  // A sibling after the page (never a wrapper around it), so the page keeps its place in the tree.
  const adSlot = ad && adsOn && showsShellAd(pathname) ? <div className={cn(!bleed && "mt-8")}>{ad}</div> : null;
  return (
    <TatvaOpsOriginProvider value={opsOrigin}>
      {memberNav ? (
        <ChromeShell bleed={bleed} notice={notice} launcher={launcher}>
          {children}
          {adSlot}
        </ChromeShell>
      ) : (
        <LegacyShell bleed={bleed} launcher={launcher}>
          {children}
          {adSlot}
        </LegacyShell>
      )}
    </TatvaOpsOriginProvider>
  );
}

/** The shell as it was before discovery-member-nav, now full width. */
function LegacyShell({
  children,
  bleed,
  launcher,
}: Readonly<{ children: ReactNode; bleed: boolean; launcher?: ReactNode }>) {
  const copy = useDictionary();
  const pathname = usePathname();
  // The inbox has no marketing footer.
  const inbox = pathname.startsWith("/messages");
  // <main>'s enter animation (transform and filter) makes it the box an open conversation's
  // full-screen layer is placed in, so a shell that opens on the inbox skips it. Decided once,
  // so leaving the inbox does not replay it.
  const [enterAnimation] = useState(() => !inbox);
  return (
    // A column that is at least the viewport tall, with <main> taking the spare height, so the
    // footer sits at the bottom of the viewport on short pages (empty lists, error states).
    // While a conversation fills a phone screen (messaging-immersive-thread), the header, bottom
    // bar and footer are hidden below lg, which also takes them out of the tab order.
    // The bottom padding is the bottom bar's room, plus a page's phone contact bar while one is
    // mounted (--contact-bar, see useContactBarRoom), so neither covers the footer.
    <div className="flex min-h-dvh flex-col pb-[calc(4rem+var(--contact-bar,0px)+env(safe-area-inset-bottom))] md:pb-0 max-lg:[html[data-immersive=chat]_&]:pb-0">
      <SkipLink label={copy.skip} />
      <GlobalHeader launcher={launcher} />
      <CommandPalette />
      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          "min-w-0 flex-[1_0_auto] focus:outline-none",
          enterAnimation && "motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200",
          bleed ? "w-full" : "w-full px-4 py-5 sm:py-6 md:px-6 md:py-8 lg:px-8",
        )}
      >
        {children}
      </main>
      {bleed || inbox ? null : <SiteFooter />}
      <MobileBottomNav />
    </div>
  );
}
