"use client";

/**
 * Building blocks of the member shell (feature discovery-member-nav): the linked lockup, the
 * header and phone-bar tabs, count badges, the member's avatar, link icons and sign-out.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import {
  Bookmark,
  Briefcase,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  Camera,
  ChartLine,
  ClipboardList,
  Compass,
  FolderKanban,
  Hammer,
  Handshake,
  HardHat,
  Layers,
  MessagesSquare,
  Newspaper,
  NotebookPen,
  Package,
  PenLine,
  ShieldCheck,
  UserRound,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { IdentitiLockup } from "@/components/brand/identiti-mark";
import { InitialsAvatar } from "@/components/identity/visuals";
import { badgeLabel, type ActivityLinkId, type CreateLinkId } from "@/components/layout/shell-nav";
import { signOut } from "@/lib/actions/network";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";

/** The linked lockup. Visible words form the accessible name (WCAG 2.5.3). */
export function ShellBrand({ href }: Readonly<{ href: string }>) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 max-w-full shrink-0 items-center overflow-visible rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <IdentitiLockup size="nav" tone="default" showMark showRule={false} className="max-[359px]:[&>p]:sr-only" />
      <span className="sr-only"> home</span>
    </Link>
  );
}

/** A count on an icon: drawn only for a real, positive count. The number is announced by the caller. */
export function CountBadge({ count, className }: Readonly<{ count: number | null | undefined; className?: string }>) {
  const label = badgeLabel(count);
  if (!label) return null;
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand px-1 text-[10px] font-semibold leading-none tabular-nums text-white ring-2 ring-white",
        className,
      )}
    >
      {label}
    </span>
  );
}

/** A plain "something new" dot, for states that are not a count. */
export function NewDot({ className }: Readonly<{ className?: string }>) {
  return <span aria-hidden className={cn("pointer-events-none absolute size-2.5 rounded-full bg-brand ring-2 ring-white", className)} />;
}

type AvatarProfile = Readonly<{ id: string; fullName: string; avatarPath: string | null }>;

/** The member's real photo, their initials while there is none, a person glyph before a profile exists. */
export function MemberAvatar({
  profile,
  size,
  className,
}: Readonly<{ profile: AvatarProfile | null; size: number; className?: string }>) {
  if (!profile) {
    return (
      <span
        aria-hidden
        className={cn("grid shrink-0 place-items-center rounded-full bg-surface-muted text-muted-foreground ring-2 ring-white", className)}
        style={{ width: size, height: size }}
      >
        <UserRound className="size-[60%]" strokeWidth={1.75} />
      </span>
    );
  }
  return (
    <InitialsAvatar
      initials={initialsFromName(profile.fullName)}
      hue={hueFromId(profile.id)}
      size={size}
      src={profile.avatarPath}
      className={className}
    />
  );
}

/** Header tab (md and up): icon over a 12px label from lg; icon only on tablets. */
export const HEADER_TAB = cn(
  "group relative flex h-14 min-w-11 shrink-0 flex-col items-center justify-center gap-1 px-2 text-muted-foreground outline-none transition-colors duration-150 ease-out hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none lg:min-w-[4.25rem]",
  // The current page: ink label and a 2px brand rule on the header's hairline.
  "after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-t-full after:transition-colors after:duration-150",
);
export const HEADER_TAB_ACTIVE = "text-foreground after:bg-brand";
export const HEADER_TAB_IDLE = "after:bg-transparent data-[state=open]:text-foreground";
export const HEADER_TAB_LABEL =
  "sr-only text-[12px] font-medium leading-none tracking-[-0.005em] lg:not-sr-only lg:inline-flex lg:items-center lg:gap-0.5";

export function HeaderTab({
  href,
  label,
  icon: Icon,
  active,
  count,
  dot = false,
  suffix = "",
}: Readonly<{
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  count?: number;
  dot?: boolean;
  /** Read after the label, e.g. ", 3 unread". */
  suffix?: string;
}>) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={cn(HEADER_TAB, active ? HEADER_TAB_ACTIVE : HEADER_TAB_IDLE)}>
      <span className="relative grid size-6 place-items-center">
        <Icon className="size-[22px]" strokeWidth={active ? 2.1 : 1.75} aria-hidden />
        <CountBadge count={count} className="-right-2.5 -top-1.5" />
        {dot ? <NewDot className="-right-0.5 -top-0.5" /> : null}
      </span>
      <span className={HEADER_TAB_LABEL}>{label}</span>
      {suffix ? <span className="sr-only">{suffix}</span> : null}
    </Link>
  );
}

/** Phone tab: 24px icon over a 12px label, 56px tall (other fixed bars sit 57px up for it). */
export const BAR_TAB = cn(
  "relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 px-1 text-[12px] font-medium leading-none tracking-[-0.005em] text-muted-foreground outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring active:bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] motion-reduce:transition-none",
  // The current tab: brand icon and label, and a short rule on the bar's top edge.
  "before:absolute before:inset-x-[30%] before:top-0 before:h-0.5 before:rounded-b-full before:bg-transparent",
);

export function BarTab({
  href,
  label,
  icon: Icon,
  active,
  count,
  dot = false,
  suffix = "",
  glyph,
  className,
}: Readonly<{
  href: string;
  label: string;
  icon?: LucideIcon;
  active: boolean;
  count?: number;
  dot?: boolean;
  suffix?: string;
  /** Drawn instead of the icon (the member's photo on Me). */
  glyph?: ReactNode;
  className?: string;
}>) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(BAR_TAB, active && "text-brand before:bg-brand", className)}
    >
      <span className="relative grid size-6 place-items-center">
        {glyph ?? (Icon ? <Icon className="size-6" strokeWidth={active ? 2.1 : 1.75} aria-hidden /> : null)}
        <CountBadge count={count} className="-right-3 -top-1.5" />
        {dot ? <NewDot className="-right-1 -top-0.5" /> : null}
      </span>
      <span className={cn("max-w-full truncate", active && "font-semibold")}>{label}</span>
      {suffix ? <span className="sr-only">{suffix}</span> : null}
    </Link>
  );
}

/** Icons for the directory links in menus, sheets and the footer. */
export const LINK_ICONS: Readonly<Record<string, LucideIcon>> = {
  "/professionals": UserRound,
  "/gig-workers": HardHat,
  "/hire": Hammer,
  "/companies": Building2,
  "/service-brands": Wrench,
  "/product-brands": Package,
  "/services": Handshake,
  "/projects": FolderKanban,
  "/journals": NotebookPen,
  "/trust": ShieldCheck,
  "/careers": Briefcase,
  "/jobs": BriefcaseBusiness,
  "/gigs": CalendarClock,
  "/feed": Newspaper,
  "/forums": MessagesSquare,
  "/skills": Layers,
};

export function linkIcon(href: string): LucideIcon {
  return LINK_ICONS[href] ?? Compass;
}

export const CREATE_ICONS: Readonly<Record<CreateLinkId, LucideIcon>> = {
  update: PenLine,
  photo: Camera,
  job: BriefcaseBusiness,
  gig: CalendarClock,
  organisation: Building2,
  journal: NotebookPen,
};

export const ACTIVITY_ICONS: Readonly<Record<ActivityLinkId, LucideIcon>> = {
  applications: ClipboardList,
  saved: Bookmark,
  insights: ChartLine,
  network: Users,
};

const SIGN_OUT_FAILED = "Could not sign out. Check your connection and try again.";

/**
 * Signs out, then leaves for the home page once the session is gone, so the next render is
 * signed out (the navigation never races the action). A failure says so and stays put.
 */
export function useSignOut(): Readonly<{ signOut: () => void; signingOut: boolean }> {
  const router = useRouter();
  const [signingOut, start] = useTransition();
  const run = () => {
    start(async () => {
      try {
        const result = await signOut();
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        router.replace("/");
        router.refresh();
      } catch {
        toast.error(SIGN_OUT_FAILED);
      }
    });
  };
  return { signOut: run, signingOut };
}
