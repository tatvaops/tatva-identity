"use client";

/**
 * The site header of the member shell (feature discovery-member-nav).
 *
 * Members: the logo opens Home (/feed). From md up the header carries Home, Network, Work,
 * Messages and Notifications, then Post, Explore and Me; on phones the tab bar carries those
 * and the header keeps search, notifications and the account sheet.
 * Visitors: the logo opens Discover (/). People, Companies, Projects and Work, then Explore,
 * Sign in and "Build your passport". No bell and no inbox: there is nothing to receive yet.
 *
 * `launcher` is the slot for a Tatva apps launcher button: the first item on the right.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Bell, BriefcaseBusiness, House, MessageCircle, Search, Users } from "lucide-react";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { useDictionary } from "@/components/providers/locale-provider";
import { useSession } from "@/components/providers/session-provider";
import { useViewerConnections } from "@/components/providers/viewer-connections-provider";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { BellPopover } from "@/components/layout/bell-popover";
import { AccountMenu, ExploreMenu, MemberSheet, PostMenu, VisitorSheet } from "@/components/layout/shell-menus";
import {
  BELL_PREVIEW_FEATURE,
  BUILD_PASSPORT_HREF,
  CHROME_TRAITS,
  FOCUS_BAR_SLOT_ID,
  MEMBER_HOME_HREF,
  SINGLE_BOARD_FEATURE,
  VISITOR_PRIMARY,
  hasIncomingRequests,
  memberTabFor,
  memberWorkHref,
  normaliseShellPath,
  primaryLinkFor,
  signInHref,
  unreadSuffix,
  type ChromeMode,
} from "@/components/layout/shell-nav";
import { CountBadge, HeaderTab, ShellBrand, useSignOut } from "@/components/layout/shell-parts";
import { cn } from "@/lib/utils";

const HEADER_SURFACE =
  "sticky top-0 z-40 border-b border-border bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur-md supports-[backdrop-filter]:bg-white/80";

const ICON_BUTTON =
  "relative grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground outline-none transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none md:size-9";

function HeaderFrame({ mode, children }: Readonly<{ mode: ChromeMode; children: ReactNode }>) {
  return (
    <header
      className={cn(
        HEADER_SURFACE,
        // An open chat on a phone is its own screen (from the address, so there is no flash) ...
        CHROME_TRAITS[mode].header === "hidden-below-lg" && "max-lg:hidden",
        // ... and while the inbox opens a thread before the address changes.
        "max-lg:[html[data-immersive=chat]_&]:hidden",
      )}
    >
      <div className="page-wrap">
        <div className="flex h-14 min-w-0 items-center gap-2 px-4 md:gap-3 md:px-6 lg:px-8">{children}</div>
      </div>
    </header>
  );
}

/** Search: a field-like link on wide screens, an icon below. Slash opens search, Control K the jump menu. */
function SearchPill({ className }: Readonly<{ className?: string }>) {
  return (
    <Link
      href="/search"
      className={cn(
        "hidden h-9 min-w-0 items-center gap-2 rounded-full border border-border bg-[color-mix(in_srgb,var(--foreground)_2.5%,white)] px-3 text-[13px] text-muted-foreground outline-none transition-[border-color,background-color,color] duration-150 hover:border-border-strong hover:bg-white hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
        className,
      )}
    >
      <Search className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate">Search people, companies, work</span>
      <Kbd aria-hidden className="shrink-0">
        /
      </Kbd>
      <span className="sr-only">. Press slash to open search, or Control K to jump.</span>
    </Link>
  );
}

function SearchIcon({ className }: Readonly<{ className?: string }>) {
  const copy = useDictionary();
  return (
    <Link href="/search" className={cn(ICON_BUTTON, className)} aria-label={`${copy.search}. Press slash to open search, or Control K to jump.`}>
      <Search className="size-[19px]" aria-hidden />
    </Link>
  );
}

export function ShellHeader({ mode, launcher }: Readonly<{ mode: ChromeMode; launcher?: ReactNode }>) {
  const { userId } = useSession();
  return userId ? <MemberHeader mode={mode} launcher={launcher} /> : <VisitorHeader mode={mode} launcher={launcher} />;
}

function MemberHeader({ mode, launcher }: Readonly<{ mode: ChromeMode; launcher?: ReactNode }>) {
  const pathname = usePathname();
  const { profile, unreadMessageCount, unreadNotificationCount } = useSession();
  const connections = useViewerConnections();
  const singleBoard = useFeature(SINGLE_BOARD_FEATURE);
  const bellPreview = useFeature(BELL_PREVIEW_FEATURE);
  const tab = memberTabFor(pathname, profile?.handle);
  const incoming = hasIncomingRequests(connections);
  const onNotifications = normaliseShellPath(pathname) === "/notifications";
  // Browsing a directory: Explore is the section the member is in.
  const exploring = tab === null && primaryLinkFor(pathname) !== null;

  return (
    <HeaderFrame mode={mode}>
      <ShellBrand href={MEMBER_HOME_HREF} />
      <SearchPill className="lg:flex lg:flex-1 lg:max-w-56 xl:max-w-72" />

      <div className="ml-auto flex min-w-0 shrink-0 items-center gap-0.5 md:gap-0">
        {/* Slot: Tatva apps launcher. */}
        {launcher}
        <SearchIcon className="lg:hidden" />

        <nav aria-label="Primary" className="hidden items-center md:flex">
          <HeaderTab href={MEMBER_HOME_HREF} label="Home" icon={House} active={tab === "home"} />
          <HeaderTab
            href="/network"
            label="Network"
            icon={Users}
            active={tab === "network"}
            dot={incoming}
            suffix={incoming ? ", new connection requests" : ""}
          />
          <HeaderTab href={memberWorkHref(profile?.occupationMode, singleBoard)} label="Work" icon={BriefcaseBusiness} active={tab === "work"} />
          <HeaderTab
            href="/messages"
            label="Messages"
            icon={MessageCircle}
            active={tab === "inbox"}
            count={unreadMessageCount}
            suffix={unreadSuffix(unreadMessageCount)}
          />
          {bellPreview && !onNotifications ? (
            <BellPopover count={unreadNotificationCount} label="Notifications" />
          ) : (
            <HeaderTab
              href="/notifications"
              label="Notifications"
              icon={Bell}
              active={onNotifications}
              count={unreadNotificationCount}
              suffix={unreadSuffix(unreadNotificationCount)}
            />
          )}
        </nav>

        <span aria-hidden className="mx-1 hidden h-8 w-px bg-border md:block" />
        <PostMenu />
        <ExploreMenu variant="tab" active={exploring} includeFeed={false} />
        <AccountMenu active={tab === "me"} />

        {/* Phones: notifications and the account sheet; the tab bar carries the rest. */}
        <Link href="/notifications" className={cn(ICON_BUTTON, "md:hidden")} aria-current={onNotifications ? "page" : undefined}>
          <Bell className="size-[20px]" strokeWidth={onNotifications ? 2.1 : 1.75} aria-hidden />
          <CountBadge count={unreadNotificationCount} className="right-0.5 top-0.5" />
          <span className="sr-only">{`Notifications${unreadSuffix(unreadNotificationCount)}`}</span>
        </Link>
        <MemberSheet />
      </div>
    </HeaderFrame>
  );
}

function VisitorHeader({ mode, launcher }: Readonly<{ mode: ChromeMode; launcher?: ReactNode }>) {
  const pathname = usePathname();
  const current = primaryLinkFor(pathname);
  return (
    <HeaderFrame mode={mode}>
      <ShellBrand href="/" />
      <nav aria-label="Primary" className="hidden min-w-0 items-center md:ml-1 md:flex lg:ml-3">
        {VISITOR_PRIMARY.map((link) => {
          const active = current === link.id;
          return (
            <Link
              key={link.id}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative inline-flex h-14 shrink-0 items-center whitespace-nowrap px-2.5 text-[13.5px] tracking-[-0.01em] outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none",
                "after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-t-full after:transition-colors after:duration-150",
                active ? "font-semibold text-foreground after:bg-brand" : "font-medium text-muted-foreground after:bg-transparent hover:text-foreground",
              )}
            >
              {link.label}
            </Link>
          );
        })}
        <ExploreMenu variant="text" includeFeed />
      </nav>

      <div className="ml-auto flex min-w-0 shrink-0 items-center gap-0.5 md:gap-1.5">
        {/* Slot: Tatva apps launcher. */}
        {launcher}
        <SearchPill className="xl:flex xl:w-60" />
        <SearchIcon className="xl:hidden" />
        <Link
          href={signInHref(pathname)}
          className="hidden h-9 shrink-0 items-center rounded-full px-3 text-[13.5px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none md:inline-flex"
        >
          Sign in
        </Link>
        <Button asChild size="sm" className="hidden h-9 px-4 text-[13px] lg:inline-flex">
          <Link href={BUILD_PASSPORT_HREF}>Build your passport</Link>
        </Button>
        <VisitorSheet />
      </div>
    </HeaderFrame>
  );
}

/**
 * Focus mode (onboarding): the logo, an empty slot the page may fill (its step and "Save and
 * exit"), and Sign out for someone who signed in with the wrong number. No navigation.
 */
export function FocusBar() {
  const { userId } = useSession();
  const { signOut, signingOut } = useSignOut();
  return (
    <header className={HEADER_SURFACE}>
      <div className="page-wrap">
        <div className="flex h-14 min-w-0 items-center gap-3 px-4 md:px-6 lg:px-8">
          <ShellBrand href={userId ? MEMBER_HOME_HREF : "/"} />
          <div id={FOCUS_BAR_SLOT_ID} className="flex min-w-0 flex-1 items-center justify-end gap-2" />
          {userId ? (
            <Button
              type="button"
              variant="ghost"
              size="touch"
              onClick={signOut}
              disabled={signingOut}
              aria-busy={signingOut || undefined}
              className="-mr-2 shrink-0 px-3 text-[13px]"
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </Button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
