import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight,
  BadgeCheck,
  BrickWall,
  Briefcase,
  ChevronRight,
  ClipboardList,
  Cog,
  Droplets,
  Fan,
  Flame,
  Hammer,
  PaintRoller,
  PencilRuler,
  Sofa,
  TrafficCone,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { publicCardFacts } from "@/components/cards/entity-cards";
import {
  DirectoryList,
  DirectoryListItem,
  DirectoryMeta,
  DirectoryTrailing,
  DIRECTORY_ABOVE,
  DIRECTORY_ROW_LINKED,
  DIRECTORY_STRETCH,
  DIRECTORY_TITLE,
} from "@/components/cards/directory-list";
import { AvailabilityBadge, VerificationBadge } from "@/components/identity/verification";
import { InitialsAvatar } from "@/components/identity/visuals";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { formatCount } from "@/lib/domain/count-line";
import { DEMO_DESCRIPTION, DEMO_LABEL, isDemoRecordId } from "@/lib/domain/demo";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { professionalTitleLabel } from "@/lib/domain/professional-titles";
import { flagsFromProfile } from "@/lib/domain/verification";
import { tradeIconKey, type HireFact, type HireFactTone, type HireTradeIcon } from "@/lib/hire/present";
import { HIRE_SECTION_LIMIT, type HirePerson, type HireRelatedLink } from "@/lib/hire/taxonomy";
import { cn } from "@/lib/utils";

/** The one link chip on the hire pages: 44px on phones, 36px from `sm`. */
export const HIRE_CHIP =
  "inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-border bg-white px-3.5 text-sm font-medium text-foreground shadow-[var(--shadow-xs)] transition-colors duration-150 hover:border-border-strong hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none sm:min-h-9";

/** A plain text link that still meets the 44px phone target. */
export const HIRE_TEXT_LINK =
  "inline-flex min-h-11 items-center gap-1 rounded-sm text-sm font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0";

/**
 * "Demo" label for a link or row that stands for demonstration records only:
 * the shared neutral, dashed demo chip. A trade and city pair has no record id
 * for DemoBadge to check, so the caller decides here.
 */
export function DemoTag({ className, about = "demonstration records only" }: Readonly<{ className?: string; about?: string }>) {
  return (
    <Badge variant="demo" title={DEMO_DESCRIPTION} className={cn("shrink-0", className)}>
      {DEMO_LABEL}
      <span className="sr-only">: {about}</span>
    </Badge>
  );
}

const TRADE_ICONS: Readonly<Record<HireTradeIcon, LucideIcon>> = {
  weld: Flame,
  electrical: Zap,
  plumbing: Droplets,
  hvac: Fan,
  carpentry: Hammer,
  painting: PaintRoller,
  masonry: BrickWall,
  interiors: Sofa,
  design: PencilRuler,
  safety: TrafficCone,
  engineering: Cog,
  supervision: ClipboardList,
  general: Briefcase,
};

/** A small, decorative mark for a trade, picked from its label. */
export function TradeMark({ label, className }: Readonly<{ label: string; className?: string }>) {
  const Icon = TRADE_ICONS[tradeIconKey(label)];
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-[10px] bg-[color-mix(in_srgb,var(--brand)_7%,white)] text-brand ring-1 ring-inset ring-brand/10",
        className,
      )}
    >
      <Icon className="size-[18px]" strokeWidth={1.75} />
    </span>
  );
}

/** Section heading on the hire pages: display h2, an optional count on the right and one line of context. */
export function HireSectionHead({
  id,
  title,
  meta,
  children,
}: Readonly<{ id: string; title: string; meta?: string | null; children?: ReactNode }>) {
  return (
    <div className="min-w-0">
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="type-title min-w-0 break-words text-foreground">
          {title}
        </h2>
        {meta ? <p className="type-meta tabular-nums">{meta}</p> : null}
      </div>
      {children ? <p className="mt-1.5 max-w-2xl text-sm leading-6 text-text-secondary">{children}</p> : null}
    </div>
  );
}

const FACT_VARIANT: Readonly<Record<HireFactTone, BadgeVariant>> = {
  neutral: "neutral",
  brand: "brand",
  verified: "verified",
  demo: "demo",
};

/** Count chips under a page title. Each label is a count of records on the page. */
export function HireFactChips({ facts, className }: Readonly<{ facts: readonly HireFact[]; className?: string }>) {
  if (facts.length === 0) return null;
  return (
    <ul aria-label="On this page" className={cn("flex min-w-0 flex-wrap gap-1.5", className)}>
      {facts.map((fact) => (
        <li key={fact.key} className="max-w-full">
          <Badge variant={FACT_VARIANT[fact.tone]} size="md" className="gap-1.5">
            {fact.tone === "verified" ? <BadgeCheck aria-hidden /> : null}
            {fact.tone === "brand" ? <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-brand" /> : null}
            {fact.label}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

/** One demonstration trade and city pair: "Welders · Ahmedabad  Demo". */
export function HireDemoPairChip({ href, trade, city }: Readonly<{ href: string; trade: string; city: string }>) {
  return (
    <Link href={href} className={cn(HIRE_CHIP, "border-dashed")}>
      <span className="truncate">
        {trade}
        <span aria-hidden className="px-1.5 text-muted-foreground">
          ·
        </span>
        <span className="sr-only"> in </span>
        <span className="font-normal text-text-secondary">{city}</span>
      </span>
      <DemoTag />
    </Link>
  );
}

export function HireBreadcrumb({ items }: Readonly<{ items: Array<{ label: string; href?: string }> }>) {
  return (
    <nav aria-label="Breadcrumb" className="mb-3">
      <ol className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-1 text-sm text-muted-foreground">
        {items.map((item, i) => (
          <li key={item.label} className="inline-flex min-w-0 items-center gap-1">
            {i > 0 ? <ChevronRight className="size-3.5 shrink-0" aria-hidden /> : null}
            {item.href ? (
              <Link
                href={item.href}
                className="inline-flex min-h-11 items-center rounded-sm font-medium text-text-secondary hover:text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
              >
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="truncate font-medium text-foreground">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * One member. Location, availability and preferred roles were already reduced
 * to their public values (toHirePerson); verification chips render only for
 * checks that are actually verified, and a demonstration record says so.
 */
export function HirePersonRow({ person }: Readonly<{ person: HirePerson }>) {
  const { profile } = person;
  const facts = publicCardFacts(profile);
  const verified = flagsFromProfile(profile).filter((flag) => flag.state === "verified");
  const role = profile.headline?.trim() || professionalTitleLabel(profile.professionalTitle);
  const demo = isDemoRecordId(profile.id);
  return (
    <article className={DIRECTORY_ROW_LINKED}>
      <InitialsAvatar
        initials={initialsFromName(profile.fullName)}
        hue={hueFromId(profile.id)}
        size={40}
        src={profile.avatarPath}
      />
      <div className="min-w-0 flex-1">
        <h3 className="min-w-0">
          <Link href={personPublicHref(profile.handle, profile.occupationMode)} className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH)}>
            {profile.fullName}
          </Link>
        </h3>
        {role ? <p className="mt-0.5 line-clamp-1 text-sm text-text-secondary">{role}</p> : null}
        <DirectoryMeta items={[facts.city, person.skills.slice(0, 2).join(", ") || null]} />
        <div className={cn("mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden", DIRECTORY_ABOVE)}>
          {demo ? <DemoTag about="demonstration record, not a real person" /> : null}
          {facts.availability ? <AvailabilityBadge status={facts.availability} /> : null}
          {verified.map((flag) => (
            <VerificationBadge key={flag.kind} flag={flag} />
          ))}
        </div>
      </div>
      <DirectoryTrailing />
    </article>
  );
}

export function HirePeopleSection({
  id,
  title,
  note,
  people,
  moreHref,
  moreLabel,
}: Readonly<{
  id: string;
  title: string;
  note?: ReactNode;
  people: HirePerson[];
  moreHref?: string;
  moreLabel?: string;
}>) {
  if (people.length === 0) return null;
  const shown = people.slice(0, HIRE_SECTION_LIMIT);
  return (
    <section aria-labelledby={id} className="min-w-0">
      <div className="mb-2.5 flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="type-title min-w-0 break-words text-foreground">
          {title}
        </h2>
        <p className="type-meta tabular-nums">
          {shown.length < people.length
            ? `Showing ${formatCount(shown.length)} of ${formatCount(people.length)}`
            : `${formatCount(people.length)} listed`}
        </p>
      </div>
      {note ? <p className="mb-2.5 max-w-2xl text-sm leading-6 text-text-secondary">{note}</p> : null}
      <DirectoryList aria-label={title}>
        {shown.map((person) => (
          <DirectoryListItem key={person.profile.id}>
            <HirePersonRow person={person} />
          </DirectoryListItem>
        ))}
      </DirectoryList>
      {moreHref && moreLabel ? (
        <p className="mt-2.5">
          <Link href={moreHref} className={HIRE_TEXT_LINK}>
            {moreLabel}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </p>
      ) : null}
    </section>
  );
}

/** Shown when part of the data behind a page failed to load, so no count is read as complete. */
export function HireIncompleteNotice({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <p role="status" className="max-w-3xl rounded-xl border border-border-strong bg-white px-3.5 py-3 text-sm leading-6 text-foreground">
      <span className="font-semibold">Incomplete. </span>
      {children}
    </p>
  );
}

/** Demonstration-only notice, in the neutral dashed demo style. Says plainly that the people are not real. */
export function HireDemoNotice({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <p className="rounded-xl border border-dashed border-border-strong bg-white/80 px-3.5 py-3 text-sm leading-6 text-text-secondary">
      <span className="font-semibold text-foreground">Demonstration. </span>
      {children}
    </p>
  );
}

/** Links to other trade and city pages; a live page shows its live count, a sample-only page its Demo chip. */
export function HireLinkChips({
  id,
  title,
  links,
}: Readonly<{ id: string; title: string; links: HireRelatedLink[] }>) {
  if (links.length === 0) return null;
  return (
    <section aria-labelledby={id} className="min-w-0">
      <h2 id={id} className="type-card text-foreground">
        {title}
      </h2>
      <ul className="mt-2.5 flex flex-wrap gap-2">
        {links.map((link) => (
          <li key={link.href} className="max-w-full">
            <Link href={link.href} className={cn(HIRE_CHIP, link.demoOnly && "border-dashed")}>
              <span className="truncate">{link.label}</span>
              {link.demoOnly ? (
                <DemoTag />
              ) : (
                <span className="type-meta tabular-nums">
                  {formatCount(link.real)}
                  <span className="sr-only"> live</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
