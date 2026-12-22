"use client";

/**
 * Menus of the member shell (feature discovery-member-nav).
 * Desktop: Post, Explore and the account menu ("Me"), grouped and with icons.
 * Phones: the account sheet (member) and the explore sheet (visitor), as bottom sheets, so
 * directories, settings and posting stay one tap from the header without crowding the tab bar.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ArrowUpRight, ChevronDown, Compass, Gauge, IdCard, LogIn, LogOut, Menu, PenLine, Settings, SquarePen, type LucideIcon } from "lucide-react";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { useSession } from "@/components/providers/session-provider";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ACTIVITY_LINKS,
  BUILD_PASSPORT_HREF,
  CREATE_LINKS,
  PERSONAL_CREATE_IDS,
  SINGLE_BOARD_FEATURE,
  exploreGroups,
  ownPassportHref,
  signInHref,
  type ShellLinkGroup,
} from "@/components/layout/shell-nav";
import {
  ACTIVITY_ICONS,
  CREATE_ICONS,
  HEADER_TAB,
  HEADER_TAB_ACTIVE,
  HEADER_TAB_IDLE,
  HEADER_TAB_LABEL,
  MemberAvatar,
  linkIcon,
  useSignOut,
} from "@/components/layout/shell-parts";
import { useTatvaAppLinks } from "@/components/layout/tatva-ecosystem-launcher";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";
import { cn } from "@/lib/utils";

/** The directory groups for this viewer and the current switches. */
function useExploreGroups(includeFeed: boolean): ShellLinkGroup[] {
  const hirePages = useFeature(SURFACE_FLAGS.hirePages);
  const singleBoard = useFeature(SINGLE_BOARD_FEATURE);
  return exploreGroups({ hirePages, singleBoard, includeFeed });
}

function MenuLink({ href, icon: Icon, children }: Readonly<{ href: string; icon: LucideIcon; children: ReactNode }>) {
  return (
    <DropdownMenuItem asChild>
      <Link href={href}>
        <Icon className="text-muted-foreground" strokeWidth={1.75} aria-hidden />
        <span className="min-w-0 truncate">{children}</span>
      </Link>
    </DropdownMenuItem>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Desktop menus                                                                               */
/* ------------------------------------------------------------------------------------------ */

/** Post (members, md and up): share an update, a work photo or a site journal, or publish for an organisation. */
export function PostMenu() {
  const share = CREATE_LINKS.filter((link) => PERSONAL_CREATE_IDS.has(link.id));
  const publish = CREATE_LINKS.filter((link) => !PERSONAL_CREATE_IDS.has(link.id));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={cn(HEADER_TAB, HEADER_TAB_IDLE, "hidden md:flex")}>
          <span className="relative grid size-6 place-items-center">
            <SquarePen className="size-[21px]" strokeWidth={1.75} aria-hidden />
          </span>
          <span className={HEADER_TAB_LABEL}>
            Post
            <ChevronDown className="size-3 opacity-70" aria-hidden />
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Share</DropdownMenuLabel>
        {share.map((link) => (
          <MenuLink key={link.id} href={link.href} icon={CREATE_ICONS[link.id]}>
            {link.label}
          </MenuLink>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>For your organisation</DropdownMenuLabel>
        {publish.map((link) => (
          <MenuLink key={link.id} href={link.href} icon={CREATE_ICONS[link.id]}>
            {link.label}
          </MenuLink>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Every directory in one place, people first. Members get an icon tab beside Post; visitors a
 * text link after their four destinations.
 */
export function ExploreMenu({
  variant,
  active = false,
  includeFeed,
}: Readonly<{ variant: "tab" | "text"; active?: boolean; includeFeed: boolean }>) {
  const groups = useExploreGroups(includeFeed);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === "tab" ? (
          <button type="button" className={cn(HEADER_TAB, active ? HEADER_TAB_ACTIVE : HEADER_TAB_IDLE, "hidden md:flex")}>
            <span className="relative grid size-6 place-items-center">
              <Compass className="size-[22px]" strokeWidth={active ? 2.1 : 1.75} aria-hidden />
            </span>
            <span className={HEADER_TAB_LABEL}>
              Explore
              <ChevronDown className="size-3 opacity-70" aria-hidden />
            </span>
            {active ? <span className="sr-only">, current section</span> : null}
          </button>
        ) : (
          <button
            type="button"
            className="inline-flex h-14 shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-[13.5px] font-medium tracking-[-0.01em] text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-[state=open]:text-foreground motion-reduce:transition-none"
          >
            Explore
            <ChevronDown className="size-3.5 opacity-70" aria-hidden />
          </button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={variant === "tab" ? "end" : "start"} className="w-[min(32rem,calc(100vw-2rem))] p-1.5">
        <div className="grid grid-cols-2 gap-x-1.5 gap-y-1">
          {groups.map((group) => (
            <DropdownMenuGroup key={group.id} className="min-w-0">
              <DropdownMenuLabel>{group.title}</DropdownMenuLabel>
              {group.links.map((link) => (
                <MenuLink key={link.href} href={link.href} icon={linkIcon(link.href)}>
                  {link.label}
                </MenuLink>
              ))}
            </DropdownMenuGroup>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** "Me" (members, md and up): the member's passport, activity, settings and sign-out, grouped. */
export function AccountMenu({ active }: Readonly<{ active: boolean }>) {
  const { profile, userId, isPlatformAdmin } = useSession();
  const { signOut, signingOut } = useSignOut();
  const publicHref = ownPassportHref(profile, Boolean(userId));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={cn(HEADER_TAB, active ? HEADER_TAB_ACTIVE : HEADER_TAB_IDLE, "hidden md:flex")}>
          <span className="relative grid size-6 place-items-center">
            <MemberAvatar profile={profile} size={24} className={active ? "ring-brand" : undefined} />
          </span>
          <span className={HEADER_TAB_LABEL}>
            Me
            <ChevronDown className="size-3 opacity-70" aria-hidden />
          </span>
          <span className="sr-only">{active ? ", account menu, current section" : ", account menu"}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        {profile ? (
          <div className="flex min-w-0 items-center gap-3 px-3 pb-2.5 pt-2">
            <MemberAvatar profile={profile} size={40} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-[-0.01em] text-foreground">{profile.fullName}</p>
              {profile.headline ? <p className="truncate text-[13px] leading-5 text-muted-foreground">{profile.headline}</p> : null}
            </div>
          </div>
        ) : null}
        <DropdownMenuGroup>
          <DropdownMenuLabel>Your passport</DropdownMenuLabel>
          {profile ? (
            <>
              <MenuLink href={publicHref} icon={IdCard}>
                View public passport
              </MenuLink>
              <MenuLink href="/passport" icon={PenLine}>
                Edit passport
              </MenuLink>
            </>
          ) : (
            <MenuLink href="/onboarding" icon={IdCard}>
              Set up your passport
            </MenuLink>
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Activity</DropdownMenuLabel>
          {ACTIVITY_LINKS.map((link) => (
            <MenuLink key={link.id} href={link.href} icon={ACTIVITY_ICONS[link.id]}>
              {link.label}
            </MenuLink>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <MenuLink href="/settings" icon={Settings}>
          Settings
        </MenuLink>
        {isPlatformAdmin ? (
          <MenuLink href="/admin" icon={Gauge}>
            Operations
          </MenuLink>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={signOut} disabled={signingOut}>
          <LogOut className="text-muted-foreground" strokeWidth={1.75} aria-hidden />
          {signingOut ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Phone sheets                                                                                */
/* ------------------------------------------------------------------------------------------ */

const SHEET_ROW =
  "flex min-h-11 min-w-0 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium text-foreground outline-none transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] active:bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none";

function SheetLink({
  href,
  icon: Icon,
  label,
  onNavigate,
}: Readonly<{ href: string; icon: LucideIcon; label: string; onNavigate: () => void }>) {
  return (
    <Link href={href} onClick={onNavigate} className={SHEET_ROW}>
      <Icon className="size-[18px] shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
      <span className="min-w-0 truncate">{label}</span>
    </Link>
  );
}

function SheetSection({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <section className="border-t border-border pt-3 first:border-t-0 first:pt-0">
      <h3 className="type-micro px-2.5">{title}</h3>
      <div className="mt-1.5 grid grid-cols-2 gap-x-1 gap-y-0.5">{children}</div>
    </section>
  );
}

function ExploreSections({ groups, onNavigate }: Readonly<{ groups: ShellLinkGroup[]; onNavigate: () => void }>) {
  return (
    <>
      {groups.map((group) => (
        <SheetSection key={group.id} title={group.title}>
          {group.links.map((link) => (
            <SheetLink key={link.href} href={link.href} icon={linkIcon(link.href)} label={link.label} onNavigate={onNavigate} />
          ))}
        </SheetSection>
      ))}
    </>
  );
}

/** The other Tatva apps, in new tabs. Nothing while the launcher switch is off or no origin is known. */
function TatvaAppsSection({ onNavigate }: Readonly<{ onNavigate: () => void }>) {
  const apps = useTatvaAppLinks();
  if (apps.length === 0) return null;
  return (
    <SheetSection title="Tatva apps">
      {apps.map((app) => (
        <a key={app.id} href={app.href} target="_blank" rel="noopener noreferrer" onClick={onNavigate} className={SHEET_ROW}>
          <ArrowUpRight className="size-[18px] shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
          <span className="min-w-0 truncate">
            {app.name}
            {app.soon ? " · Soon" : ""}
          </span>
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ))}
    </SheetSection>
  );
}

const SHEET_TRIGGER =
  "grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground outline-none transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none md:hidden";

/**
 * Phones: the menu button opens the member's passport, activity, posting, directories and
 * sign-out. (The member's photo already sits on the Me tab, so this is a plain menu icon.)
 */
export function MemberSheet() {
  const [open, setOpen] = useState(false);
  const { profile, userId, isPlatformAdmin } = useSession();
  const groups = useExploreGroups(false);
  const { signOut, signingOut } = useSignOut();
  const close = () => setOpen(false);
  const publicHref = ownPassportHref(profile, Boolean(userId));
  return (
    <>
      <button
        type="button"
        className={SHEET_TRIGGER}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Menu className="size-[22px]" strokeWidth={1.75} aria-hidden />
        <span className="sr-only">Menu</span>
      </button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerTitle className="sr-only">Your account and more</DrawerTitle>
          <DrawerDescription className="sr-only">Your passport, activity, posting, every directory and sign-out.</DrawerDescription>
          <div className="space-y-4">
            <div className="px-1">
              <div className="flex min-w-0 items-center gap-3">
                <MemberAvatar profile={profile} size={48} />
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold tracking-[-0.015em] text-foreground">
                    {profile?.fullName ?? "Your account"}
                  </p>
                  {profile?.headline ? <p className="truncate text-[13px] leading-5 text-muted-foreground">{profile.headline}</p> : null}
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {profile ? (
                  <>
                    <Button asChild variant="outline" size="touch">
                      <Link href={publicHref} onClick={close}>
                        <IdCard aria-hidden />
                        View passport
                      </Link>
                    </Button>
                    <Button asChild size="touch">
                      <Link href="/passport" onClick={close}>
                        <PenLine aria-hidden />
                        Edit passport
                      </Link>
                    </Button>
                  </>
                ) : (
                  <Button asChild size="touch" className="col-span-2">
                    <Link href="/onboarding" onClick={close}>
                      Set up your passport
                    </Link>
                  </Button>
                )}
              </div>
            </div>

            <SheetSection title="Your activity">
              {ACTIVITY_LINKS.filter((link) => link.id !== "network").map((link) => (
                <SheetLink key={link.id} href={link.href} icon={ACTIVITY_ICONS[link.id]} label={link.label} onNavigate={close} />
              ))}
              <SheetLink href="/settings" icon={Settings} label="Settings" onNavigate={close} />
            </SheetSection>

            <SheetSection title="Post">
              {CREATE_LINKS.map((link) => (
                <SheetLink key={link.id} href={link.href} icon={CREATE_ICONS[link.id]} label={link.label} onNavigate={close} />
              ))}
            </SheetSection>

            <ExploreSections groups={groups} onNavigate={close} />


            <TatvaAppsSection onNavigate={close} />

            <section className="border-t border-border pt-3">
              <div className="grid gap-0.5">
                {isPlatformAdmin ? <SheetLink href="/admin" icon={Gauge} label="Operations" onNavigate={close} /> : null}
                <button
                  type="button"
                  onClick={signOut}
                  disabled={signingOut}
                  aria-busy={signingOut || undefined}
                  className={cn(SHEET_ROW, "w-full text-left disabled:opacity-60")}
                >
                  <LogOut className="size-[18px] shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
                  {signingOut ? "Signing out…" : "Sign out"}
                </button>
              </div>
            </section>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}

/** Phones, signed out: every directory, then sign-in and the way to start a passport. */
export function VisitorSheet() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const groups = useExploreGroups(true);
  const close = () => setOpen(false);
  return (
    <>
      <button
        type="button"
        className={SHEET_TRIGGER}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Menu className="size-[22px]" strokeWidth={1.75} aria-hidden />
        <span className="sr-only">Menu</span>
      </button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerTitle className="px-1 text-base font-semibold tracking-[-0.015em] text-foreground">Explore IDENTITI</DrawerTitle>
          <DrawerDescription className="px-1 text-[13px] leading-5 text-muted-foreground">
            Passports, companies, projects and work across the built world.
          </DrawerDescription>
          <div className="mt-4 space-y-4">
            <ExploreSections groups={groups} onNavigate={close} />

            <TatvaAppsSection onNavigate={close} />
            <div className="grid gap-2 border-t border-border pt-4">
              <Button asChild size="touch">
                <Link href={BUILD_PASSPORT_HREF} onClick={close}>
                  Build your passport
                </Link>
              </Button>
              <Button asChild variant="outline" size="touch">
                <Link href={signInHref(pathname)} onClick={close}>
                  <LogIn aria-hidden />
                  Sign in
                </Link>
              </Button>
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
