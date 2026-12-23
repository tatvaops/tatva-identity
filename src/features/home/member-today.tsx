import { Fragment } from "react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import {
  BadgeCheck,
  Briefcase,
  Building2,
  Camera,
  Check,
  ChevronRight,
  FolderKanban,
  Hourglass,
  Inbox,
  MessageCircle,
  MessageSquareQuote,
  QrCode,
  UserPlus,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DemoBadge } from "@/components/identity/demo-badge";
import { InitialsAvatar } from "@/components/identity/visuals";
import { TodayRowLink } from "@/features/home/today-row-link";
import { TodayShareButton } from "@/features/home/today-share-button";
import { getAuthContext } from "@/lib/data/query";
import { loadMemberToday, type MemberToday } from "@/lib/data/member-today";
import { isGigOccupation, personPublicHref } from "@/lib/domain/identiti-routes";
import type { BuildStep, BuildStepId, WaitingKind, WaitingRow } from "@/lib/domain/member-today";
import { passportEditHref } from "@/lib/domain/passport-links";
import type { PassportNextAction } from "@/lib/domain/passport-next";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { isFeatureEnabled } from "@/lib/features/flags";
import { cn } from "@/lib/utils";

/** Feature key: profile-member-home. Off: the landing page renders exactly as it did before. */
export const MEMBER_HOME_KEY = "profile-member-home";

/** A soft brand wash in the top-left corner of the greeting. */
const WASH =
  "radial-gradient(ellipse 80% 140% at 0% 0%, color-mix(in srgb, var(--brand) 7%, transparent), transparent 62%)";

const ROW =
  "group flex min-h-14 min-w-0 items-center gap-3 rounded-lg px-2.5 py-2 transition-colors duration-150 hover:bg-surface-muted/70 focus-visible:bg-surface-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none";
const CHIP = "grid size-9 shrink-0 place-items-center rounded-full";
const CHEVRON =
  "size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand motion-reduce:transition-none";
const TEXT_LINK =
  "inline-flex min-h-11 items-center rounded-sm text-[13px] font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0";
/** Quick actions: icon tiles on a phone, outlined pills once the panel is wide enough. */
const QUICK =
  "h-auto min-h-16 w-full flex-col gap-1 rounded-lg bg-white px-1 py-2 text-xs font-medium [&_svg]:size-5 @xl:min-h-11 @xl:w-auto @xl:flex-row @xl:gap-2 @xl:rounded-full @xl:px-4 @xl:py-0 @xl:text-[13px] @xl:[&_svg]:size-4";

const WAITING_ICON: Record<WaitingKind, LucideIcon> = {
  connections: UserPlus,
  messages: MessageCircle,
  recommendations: MessageSquareQuote,
  mentions: FolderKanban,
  invites: Building2,
  applicants: Inbox,
  applications: Briefcase,
  "check-results": BadgeCheck,
  checks: Hourglass,
};

const STEP_ICON: Record<BuildStepId, LucideIcon> = { photo: Camera, role: Briefcase, skill: Wrench };

/**
 * The signed-in member's Today panel: greeting and passport progress, what is waiting for them,
 * the next passport edits (or the three Build your passport steps on a new passport) and quick
 * actions. Renders nothing for visitors, without a profile, or with the switch off.
 */
export async function MemberTodayPanel() {
  const [session, enabled] = await Promise.all([getAuthContext(), isFeatureEnabled(MEMBER_HOME_KEY)]);
  if (!enabled || !session.userId || !session.profile) return null;
  let today: MemberToday | null;
  try {
    today = await loadMemberToday(session);
  } catch (error) {
    // Next.js signals pass through; any other failure leaves the page as it was without the panel.
    unstable_rethrow(error);
    return null;
  }
  return today ? <TodayPanel today={today} /> : null;
}

function TodayPanel({ today }: Readonly<{ today: MemberToday }>) {
  const { profile, passport, waiting, organisation } = today;
  const brandNew = Boolean(passport?.brandNew);
  const greeting = profile.firstName ? `Hello, ${profile.firstName}` : "Hello";
  const subtitle = brandNew ? "Three short steps and your passport is ready to share." : profile.headline;
  const showWaiting = waiting.length > 0 || today.waitingIncomplete;
  const showSteps = Boolean(passport?.steps);
  const showNext = !showSteps && (passport?.next.length ?? 0) > 0;
  const split = showWaiting && (showSteps || showNext);
  const secondColumn = split ? "border-t border-border @2xl:border-l @2xl:border-t-0" : undefined;

  return (
    <section
      aria-labelledby="today-title"
      className="mx-auto mb-4 w-full min-w-0 max-w-[640px] sm:mb-5 lg:mb-6 lg:max-w-none xl:max-w-[1208px]"
    >
      <div className="@container overflow-hidden rounded-xl border border-border bg-white shadow-[var(--shadow-card)]">
        <header
          className="flex flex-col gap-4 px-4 pb-4 pt-4 sm:px-5 sm:pt-5 @2xl:flex-row @2xl:items-end @2xl:justify-between @2xl:gap-8"
          style={{ backgroundImage: WASH }}
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <TodayAvatar profile={profile} />
            <div className="min-w-0">
              <p className="type-micro text-brand">{brandNew ? "Welcome to IDENTITI" : "Today"}</p>
              <h2 id="today-title" className="type-display mt-1 break-words text-[1.625rem] text-foreground sm:text-[1.875rem]">
                {greeting}
              </h2>
              {subtitle ? <p className="mt-1 line-clamp-2 text-sm leading-5 text-text-secondary">{subtitle}</p> : null}
            </div>
          </div>
          {passport ? (
            <StrengthMeter completeness={passport.completeness} filled={passport.filled} scored={passport.scored} />
          ) : (
            <p className="text-[13px] leading-5 text-muted-foreground @2xl:max-w-64 @2xl:text-right">
              Your passport progress could not be loaded just now.
            </p>
          )}
        </header>

        {showWaiting || showSteps || showNext ? (
          <div className={cn("grid border-t border-border", split && "@2xl:grid-cols-2")}>
            {showWaiting ? <WaitingList rows={waiting} incomplete={today.waitingIncomplete} /> : null}
            {passport?.steps ? <BuildSteps steps={passport.steps} wide={!split} className={secondColumn} /> : null}
            {showNext && passport ? <NextSteps actions={passport.next} wide={!split} className={secondColumn} /> : null}
          </div>
        ) : null}

        <QuickActions profile={profile} organisation={organisation} />
      </div>
    </section>
  );
}

function TodayAvatar({ profile }: Readonly<{ profile: MemberToday["profile"] }>) {
  const avatar = (
    <InitialsAvatar
      initials={initialsFromName(profile.fullName)}
      hue={hueFromId(profile.id)}
      size={56}
      src={profile.avatarPath}
      className="shadow-sm ring-4 ring-white"
    />
  );
  if (profile.avatarPath) return <span className="shrink-0">{avatar}</span>;
  // No photo yet: the avatar is the shortest way to the upload.
  return (
    <Link
      href={passportEditHref("photo")}
      aria-label="Add a photograph"
      className="relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      {avatar}
      <span
        className="absolute -bottom-0.5 -right-0.5 grid size-6 place-items-center rounded-full border border-border bg-white text-foreground shadow-sm"
        aria-hidden
      >
        <Camera className="size-3.5" />
      </span>
    </Link>
  );
}

function StrengthMeter({ completeness, filled, scored }: Readonly<{ completeness: number; filled: number; scored: number }>) {
  const full = filled >= scored;
  return (
    <div className="w-full min-w-0 @2xl:w-72 @2xl:shrink-0">
      <div className="flex items-baseline justify-between gap-3">
        <p id="today-strength" className="text-[13px] font-medium text-text-secondary">
          Passport progress
        </p>
        <p className="type-display text-[1.625rem] leading-none tabular-nums text-foreground" aria-hidden>
          {completeness}
          <span className="ml-0.5 font-sans text-sm font-medium tracking-normal text-muted-foreground">%</span>
        </p>
      </div>
      <div
        role="progressbar"
        aria-labelledby="today-strength"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={completeness}
        aria-valuetext={`${completeness}%: ${filled} of ${scored} sections filled in`}
        className="mt-2 h-2 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--foreground)_7%,white)]"
      >
        <div className={cn("h-full rounded-full", full ? "bg-verify" : "bg-brand")} style={{ width: `${completeness}%` }} />
      </div>
      <p className="mt-1.5 text-xs leading-4 text-muted-foreground">
        {filled} of {scored} sections filled in{full ? ". Keep it current as your work changes." : ""}
      </p>
    </div>
  );
}

function WaitingList({ rows, incomplete }: Readonly<{ rows: WaitingRow[]; incomplete: boolean }>) {
  return (
    <div className="min-w-0 px-2 py-3 sm:px-3 sm:py-3.5">
      <h3 className="type-micro px-2.5">Waiting for you</h3>
      {rows.length > 0 ? (
        <ul className="mt-1.5 space-y-0.5">
          {rows.map((row) => {
            const Icon = WAITING_ICON[row.kind];
            return (
              <li key={row.kind}>
                <TodayRowLink href={row.href} markRead={row.markRead} className={ROW}>
                  <span
                    className={cn(
                      CHIP,
                      row.kind === "checks"
                        ? "bg-surface-muted text-muted-foreground"
                        : "bg-[color-mix(in_srgb,var(--brand)_8%,white)] text-brand",
                    )}
                    aria-hidden
                  >
                    <Icon className="size-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground group-hover:text-brand">
                      {row.title}
                    </span>
                    <RowDetail row={row} />
                  </span>
                  <ChevronRight className={CHEVRON} aria-hidden />
                </TodayRowLink>
              </li>
            );
          })}
        </ul>
      ) : null}
      {incomplete ? (
        <p className="mt-1.5 px-2.5 text-xs leading-5 text-muted-foreground">
          Some of what is waiting could not be checked just now.
        </p>
      ) : null}
    </div>
  );
}

/** The names or titles behind a row's count, with the Demo label on demonstration records. */
function RowDetail({ row }: Readonly<{ row: WaitingRow }>) {
  if (row.items.length === 0) return null;
  return (
    <span className="mt-0.5 block truncate text-[13px] leading-5 text-muted-foreground">
      {row.items.map((item, index) => (
        <Fragment key={index}>
          {index > 0 ? ", " : null}
          {item.label}
          {item.id ? <DemoBadge id={item.id} className="ml-1 align-[1px]" /> : null}
        </Fragment>
      ))}
      {row.more > 0 ? ` and ${row.more} more` : null}
    </span>
  );
}

function BuildSteps({ steps, wide, className }: Readonly<{ steps: BuildStep[]; wide: boolean; className?: string }>) {
  const done = steps.filter((step) => step.done).length;
  const left = steps.length - done;
  const nextId = steps.find((step) => !step.done)?.id;
  return (
    <div className={cn("min-w-0 px-4 py-4 sm:px-5", className)}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="type-card">Build your passport</h3>
          <p className="mt-0.5 text-[13px] leading-5 text-text-secondary">
            {done === 0
              ? "Three steps. Each one opens the right form."
              : `${done} of ${steps.length} done. ${left === 1 ? "One step left." : `${left} steps left.`}`}
          </p>
        </div>
        <span className="flex shrink-0 gap-1 pt-2" aria-hidden>
          {steps.map((step) => (
            <span
              key={step.id}
              className={cn("h-1.5 w-6 rounded-full", step.done ? "bg-verify" : "bg-[color-mix(in_srgb,var(--foreground)_10%,white)]")}
            />
          ))}
        </span>
      </div>
      <ol className={cn("mt-3 grid gap-2", wide && "@2xl:grid-cols-3")}>
        {steps.map((step, index) => {
          if (step.done) {
            return (
              <li
                key={step.id}
                className="flex min-h-14 min-w-0 items-center gap-3 rounded-lg border border-border bg-surface-muted/60 px-3 py-2.5"
              >
                <span className={cn(CHIP, "size-8 bg-[color-mix(in_srgb,var(--verify)_12%,white)] text-verify")} aria-hidden>
                  <Check className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-text-secondary">
                    <span className="sr-only">Step {index + 1}: </span>
                    {step.title}
                  </span>
                  <span className="block text-xs font-medium text-verify">Done</span>
                </span>
              </li>
            );
          }
          const Icon = STEP_ICON[step.id];
          const current = step.id === nextId;
          return (
            <li key={step.id} className="min-w-0">
              <Link
                href={step.href}
                className={cn(
                  "group flex h-full min-h-14 min-w-0 items-center gap-3 rounded-lg border px-3 py-2.5 transition-[border-color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
                  current
                    ? "border-brand/35 bg-[color-mix(in_srgb,var(--brand)_4%,white)] hover:border-brand/60"
                    : "border-border bg-white hover:border-border-strong",
                )}
              >
                <span
                  className={cn(
                    CHIP,
                    "size-8",
                    current ? "bg-brand text-primary-foreground" : "bg-[color-mix(in_srgb,var(--brand)_8%,white)] text-brand",
                  )}
                  aria-hidden
                >
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground group-hover:text-brand">
                    <span className="sr-only">Step {index + 1}: </span>
                    {step.title}
                  </span>
                  <span className="mt-0.5 block text-[13px] leading-5 text-muted-foreground">{step.why}</span>
                </span>
                <ChevronRight className={CHEVRON} aria-hidden />
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function NextSteps({ actions, wide, className }: Readonly<{ actions: PassportNextAction[]; wide: boolean; className?: string }>) {
  return (
    <div className={cn("min-w-0 px-2 py-3 sm:px-3 sm:py-3.5", className)}>
      <div className="flex items-center justify-between gap-3 px-2.5">
        <h3 className="type-micro">Next for your passport</h3>
        <Link href="/passport" className={TEXT_LINK}>
          Open passport
        </Link>
      </div>
      <ol className={cn("mt-1 space-y-0.5", wide && "@2xl:grid @2xl:grid-cols-3 @2xl:gap-1 @2xl:space-y-0")}>
        {actions.map((action, index) => (
          <li key={action.id} className="min-w-0">
            <Link href={action.href} className={cn(ROW, "items-start py-2.5")}>
              <span
                className={cn(
                  CHIP,
                  "size-8 border border-brand/20 bg-[color-mix(in_srgb,var(--brand)_6%,white)] text-[13px] font-semibold tabular-nums text-brand",
                )}
                aria-hidden
              >
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-foreground group-hover:text-brand">{action.title}</span>
                <span className="mt-0.5 line-clamp-2 text-[13px] leading-5 text-muted-foreground">{action.why}</span>
              </span>
              <ChevronRight className={cn(CHEVRON, "mt-2")} aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

function QuickActions({
  profile,
  organisation,
}: Readonly<{ profile: MemberToday["profile"]; organisation: MemberToday["organisation"] }>) {
  const workHref = isGigOccupation(profile.occupationMode) ? "/gigs" : "/jobs";
  return (
    <nav aria-label="Quick actions" className="border-t border-border bg-surface-muted/40 px-3 py-3 sm:px-4 @xl:px-5">
      <ul className={cn("grid gap-2 @xl:flex @xl:flex-wrap", organisation ? "grid-cols-4" : "grid-cols-3")}>
        <li className="min-w-0">
          <Button asChild variant="outline" size="sm" className={QUICK}>
            <Link href={personPublicHref(profile.handle, profile.occupationMode)} aria-label="View my public passport">
              <QrCode aria-hidden />
              <span className="@xl:hidden">Passport</span>
              <span className="hidden @xl:inline">Public passport</span>
            </Link>
          </Button>
        </li>
        <li className="min-w-0">
          <TodayShareButton
            handle={profile.handle}
            occupationMode={profile.occupationMode}
            name={profile.fullName}
            className={QUICK}
          />
        </li>
        <li className="min-w-0">
          <Button asChild variant="outline" size="sm" className={QUICK}>
            <Link href={workHref}>
              <Briefcase aria-hidden />
              Find work
            </Link>
          </Button>
        </li>
        {organisation ? (
          <li className="min-w-0">
            <Button asChild variant="outline" size="sm" className={QUICK}>
              <Link href={`/companies/${encodeURIComponent(organisation.slug)}`} aria-label={`My company: ${organisation.name}`}>
                <Building2 aria-hidden />
                <span className="@xl:hidden">Company</span>
                <span className="hidden @xl:inline">My company</span>
              </Link>
            </Button>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
