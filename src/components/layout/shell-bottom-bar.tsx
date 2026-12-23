"use client";

/**
 * The phone tab bar of the member shell (feature discovery-member-nav), below md.
 *
 * Members: Home (/feed), Work (their trade's board), Inbox (with the unread count), Network
 * (a dot while someone asks to connect) and Me (their passport, drawn with their own photo).
 * Visitors: Discover, People, Work and Sign in.
 *
 * 56px tall plus the home-indicator inset, as before: other fixed bars sit 57px up for it.
 */
import { usePathname } from "next/navigation";
import { BriefcaseBusiness, Compass, House, LogIn, MessageCircle, UserRound, Users } from "lucide-react";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { useSession } from "@/components/providers/session-provider";
import { useViewerConnections } from "@/components/providers/viewer-connections-provider";
import {
  CHROME_TRAITS,
  MEMBER_HOME_HREF,
  SINGLE_BOARD_FEATURE,
  hasIncomingRequests,
  memberTabFor,
  memberWorkHref,
  signInHref,
  unreadSuffix,
  visitorTabFor,
  type ChromeMode,
} from "@/components/layout/shell-nav";
import { BarTab, MemberAvatar } from "@/components/layout/shell-parts";
import { cn } from "@/lib/utils";

const BAR =
  "fixed inset-x-0 bottom-0 z-40 border-t border-border bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md supports-[backdrop-filter]:bg-white/85 md:hidden print:hidden max-lg:[html[data-immersive=chat]_&]:hidden";

export function ShellBottomBar({ mode }: Readonly<{ mode: ChromeMode }>) {
  const { userId } = useSession();
  if (!CHROME_TRAITS[mode].bottomBar) return null;
  return (
    <>
      {/* Room at the end of the page, so neither the tab bar nor a page's phone contact bar (--contact-bar,
          set by useContactBarRoom in features/identiti/pro-hire-bar.tsx) covers the last row or the footer. */}
      <div aria-hidden className="h-[calc(4rem+var(--contact-bar,0px)+env(safe-area-inset-bottom))] shrink-0 md:hidden" />
      {userId ? <MemberBottomBar /> : <VisitorBottomBar />}
    </>
  );
}

function MemberBottomBar() {
  const pathname = usePathname();
  const { profile, unreadMessageCount } = useSession();
  const connections = useViewerConnections();
  const singleBoard = useFeature(SINGLE_BOARD_FEATURE);
  const tab = memberTabFor(pathname, profile?.handle);
  const incoming = hasIncomingRequests(connections);
  return (
    <nav aria-label="Main" className={BAR}>
      <ul className="grid grid-cols-5">
        <li>
          <BarTab href={MEMBER_HOME_HREF} label="Home" icon={House} active={tab === "home"} />
        </li>
        <li>
          <BarTab
            href={memberWorkHref(profile?.occupationMode, singleBoard)}
            label="Work"
            icon={BriefcaseBusiness}
            active={tab === "work"}
          />
        </li>
        <li>
          <BarTab
            href="/messages"
            label="Inbox"
            icon={MessageCircle}
            active={tab === "inbox"}
            count={unreadMessageCount}
            suffix={unreadSuffix(unreadMessageCount)}
          />
        </li>
        <li>
          <BarTab
            href="/network"
            label="Network"
            icon={Users}
            active={tab === "network"}
            dot={incoming}
            suffix={incoming ? ", new connection requests" : ""}
          />
        </li>
        <li>
          <BarTab
            href="/passport"
            label="Me"
            active={tab === "me"}
            glyph={
              profile ? (
                <MemberAvatar
                  profile={profile}
                  size={24}
                  className={cn("ring-[1.5px]", tab === "me" ? "ring-brand" : "ring-border-strong")}
                />
              ) : (
                <UserRound className="size-6" strokeWidth={tab === "me" ? 2.1 : 1.75} aria-hidden />
              )
            }
          />
        </li>
      </ul>
    </nav>
  );
}

function VisitorBottomBar() {
  const pathname = usePathname();
  const tab = visitorTabFor(pathname);
  return (
    <nav aria-label="Main" className={BAR}>
      <ul className="grid grid-cols-4">
        <li>
          <BarTab href="/" label="Discover" icon={Compass} active={tab === "discover"} />
        </li>
        <li>
          <BarTab href="/professionals" label="People" icon={UserRound} active={tab === "people"} />
        </li>
        <li>
          <BarTab href="/careers" label="Work" icon={BriefcaseBusiness} active={tab === "work"} />
        </li>
        <li>
          <BarTab
            href={signInHref(pathname)}
            label="Sign in"
            icon={LogIn}
            active={tab === "sign-in"}
            className="text-brand"
          />
        </li>
      </ul>
    </nav>
  );
}
