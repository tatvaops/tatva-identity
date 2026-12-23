import Link from "next/link";
import type { ReactNode } from "react";
import {
  BadgeCheck,
  Building2,
  ChevronRight,
  Clock3,
  Images,
  Languages,
  MapPin,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import {
  directoryCountLine,
  distinctTrade,
  experienceLabel,
  hasProof,
  proofLine,
  skillChips,
  type PeopleProof,
  type PersonProof,
  type ProofSkill,
} from "@/app/(network)/people/people-proof";
import { DemoBadge } from "@/components/identity/demo-badge";
import { publicCardFacts } from "@/components/cards/entity-cards";
import { EmptyState } from "@/components/states/empty-state";
import { InitialsAvatar } from "@/components/identity/visuals";
import { PersonRowAction } from "@/features/network/person-row-action";
import { AvailabilityBadge, VerificationBadge } from "@/components/identity/verification";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";
import { ClientFeature } from "@/components/providers/feature-flags-provider";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";
import { partition, showsRealChecks } from "@/features/identiti/directory-shared";
import { PersonMedia } from "@/features/identiti/people-directory-media";
import {
  PeopleDirectoryCta,
  PeopleDirectoryStartLink,
  PeopleDirectoryToolbar,
} from "@/features/identiti/people-directory-toolbar";
import { listPageHref } from "@/components/layout/page-count";
import { PageNav } from "@/components/layout/page-nav";
import { Badge } from "@/components/ui/badge";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { flagsFromProfile, type VerificationFlag } from "@/lib/domain/verification";
import { audienceAllows, publicViewer } from "@/lib/domain/visibility";
import { getAuthContext, hasMorePages } from "@/lib/data/query";
import { getConnectionStates } from "@/lib/data/network";
import { cn } from "@/lib/utils";
import type { PublicProfile } from "@/lib/types/identity";

/** Kept for the hire and project directories, which still use the shared ink masthead. */
export function PassportDirectoryHero({
  micro,
  title,
  body,
}: Readonly<{ micro: string; title: string; body: string }>) {
  return <DirectoryMasthead micro={micro} title={title} body={body} />;
}

type DirectoryPaging = {
  /** Current page (1-based) and its size, as requested by the page. */
  page: number;
  pageSize: number;
  /** Exact number of matching people across all pages, when known. */
  total?: number;
};

/** Employer shown on a card: only the public name and logo. */
export type DirectoryOrganisation = { name: string; logoPath?: string | null };

type DirectoryKey = "professionals" | "gig-workers";

const DIRECTORY_TABS: ReadonlyArray<readonly [DirectoryKey, string, string]> = [
  ["professionals", "Professionals", "/professionals"],
  ["gig-workers", "Gig workers", "/gig-workers"],
];

const CARD =
  "group relative flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04)] transition-[border-color,box-shadow] duration-200 ease-out hover:border-border-strong hover:shadow-[0_1px_2px_rgb(15_23_42/0.05),0_12px_28px_-16px_rgb(15_23_42/0.18)] focus-within:border-border-strong motion-reduce:transition-none";

const CARD_LINK =
  "rounded-sm outline-none after:absolute after:inset-0 after:z-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring";

const GRID = "grid grid-cols-1 gap-3.5 md:grid-cols-2 md:gap-4 xl:grid-cols-3 2xl:grid-cols-4";

/** Proof card surface: the shared card utility (hairline, 12px radius, card shadow) and the shared hover lift. */
const PROOF_CARD =
  "group relative flex h-full min-w-0 flex-col overflow-hidden surface-card lift focus-within:border-border-strong";

/** Compact proof cards: one column on phones, two on tablets, three from laptop width, four on very wide screens. */
const PROOF_GRID = "grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3 2xl:grid-cols-4";

/** Skill chips on a proof card; the rest are counted ("+2 more"). */
const SKILL_CHIP_LIMIT = 3;

/**
 * Compact page head: the shared directory masthead (eyebrow, display title, the live count
 * and one honest line, one primary action) with the directory switch as its tabs.
 */
function PeopleMasthead({
  active,
  title,
  body,
  countLine,
}: Readonly<{ active: DirectoryKey; title: string; body: string; countLine: string | null }>) {
  return (
    <DirectoryMasthead
      micro="People directory"
      title={title}
      body={body}
      count={countLine}
      tabs={<PeopleDirectoryTabs active={active} />}
    >
      <PeopleDirectoryCta className="shrink-0" />
    </DirectoryMasthead>
  );
}

/** Professionals | Gig workers, plus Hire by trade while those pages are on. */
function PeopleDirectoryTabs({ active }: Readonly<{ active: DirectoryKey }>) {
  return (
    <nav aria-label="People directories" className="mt-5 flex gap-5 border-b border-border">
      {DIRECTORY_TABS.map(([key, label, href]) => (
        <Link
          key={key}
          href={href}
          aria-current={key === active ? "page" : undefined}
          className={cn(
            "-mb-px inline-flex min-h-11 items-center border-b-2 text-sm font-medium transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
            key === active
              ? "border-foreground text-foreground"
              : "border-transparent text-text-secondary hover:text-foreground",
          )}
        >
          {label}
        </Link>
      ))}
      <ClientFeature flag={SURFACE_FLAGS.hirePages}>
        <Link
          href="/hire"
          className="-mb-px ml-auto inline-flex min-h-11 items-center gap-1 border-b-2 border-transparent text-sm font-medium text-brand transition-colors duration-150 ease-out hover:text-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
        >
          Hire by trade
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </ClientFeature>
    </nav>
  );
}

/** One quiet line saying what is listed, plus removable pills for filters that are hidden on small screens. */
/** Count line under the toolbar. The active filters are listed (and removed) by the toolbar itself. */
function ResultSummary({
  count,
  total,
  page,
  noun,
  filtered,
}: Readonly<{
  count: number;
  total?: number;
  page: number;
  noun: [string, string];
  filtered: boolean;
}>) {
  const all = typeof total === "number" ? total : count;
  if (count === 0) return null;
  return (
    <p className="text-[13px] tabular-nums text-muted-foreground" role="status">
      <span className="font-medium text-foreground">{all.toLocaleString("en-IN")}</span> {all === 1 ? noun[0] : noun[1]}
      {filtered ? (all === 1 ? " matches" : " match") : ", A to Z"}
      {all > count ? ` · page ${page}, showing ${count}` : ""}
    </p>
  );
}

function PastLastPage({ firstPage }: Readonly<{ firstPage: string }>) {
  return (
    <EmptyState
      title="No more passports on this page"
      body="This is past the end of the list. Go back to the first page or change the filters."
      action={
        <Link href={firstPage} className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0">
          First page
        </Link>
      }
    />
  );
}

const EMPTY_ACTION = "inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0";

function NoPeople({
  path,
  filtered,
  nounPlural,
  emptyBody,
}: Readonly<{ path: string; filtered: boolean; nounPlural: string; emptyBody: string }>) {
  return (
    <EmptyState
      title={filtered ? `No ${nounPlural} match these filters` : `No ${nounPlural} listed yet`}
      body={
        filtered
          ? "No published passport fits this search. Try another city, skill or availability, or clear the filters."
          : emptyBody
      }
      action={
        filtered ? (
          <Link href={path} className={EMPTY_ACTION}>
            Clear filters
          </Link>
        ) : (
          // The masthead button's action and name for this viewer: Build your passport, or Open your passport.
          <PeopleDirectoryStartLink className={EMPTY_ACTION} />
        )
      }
    />
  );
}

/** Icon + text fact. Renders nothing when the value is missing or private. */
function Fact({ icon, children }: Readonly<{ icon: ReactNode; children: ReactNode }>) {
  if (!children) return null;
  return (
    <li className="flex min-w-0 items-center gap-1.5 text-[13px] leading-5 text-text-secondary [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground">
      {icon}
      <span className="min-w-0 truncate">{children}</span>
    </li>
  );
}

/** Everything a directory card may show, already limited to what the member made public. */
function cardFacts(person: PublicProfile, organisations?: Record<string, DirectoryOrganisation>) {
  const facts = publicCardFacts(person);
  const employer =
    person.currentOrganisationId && audienceAllows(person.experienceVisibleTo, publicViewer())
      ? organisations?.[person.currentOrganisationId] ?? null
      : null;
  return {
    ...facts,
    employer,
    /** True only when the member publishes availability and has set it to not looking. */
    notLooking:
      person.availabilityStatus === "not_looking" && audienceAllows(person.availabilityVisibleTo, publicViewer()),
    /** Completed checks. A demonstration person is fictional, so it never shows one. */
    verified: showsRealChecks(person.id) ? flagsFromProfile(person).filter((flag) => flag.state === "verified") : [],
    languages: person.languages.slice(0, 3),
  };
}

/**
 * Cover paths used by more than one person on this page. A cover that repeats
 * across cards is not a personal photo, so those cards use the light band
 * instead of showing the same picture again and again.
 */
export function sharedCoverPaths(people: ReadonlyArray<PublicProfile>): ReadonlySet<string> {
  const seen = new Set<string>();
  const shared = new Set<string>();
  for (const person of people) {
    const cover = person.coverPath?.trim();
    if (!cover) continue;
    if (seen.has(cover)) shared.add(cover);
    seen.add(cover);
  }
  return shared;
}

function personalCover(person: PublicProfile, sharedCovers?: ReadonlySet<string>) {
  const cover = person.coverPath?.trim();
  return cover && !sharedCovers?.has(cover) ? cover : null;
}

/** True when the passport has nothing public to show beyond a name and photo. */
function isSparse(person: PublicProfile, organisations?: Record<string, DirectoryOrganisation>) {
  const facts = cardFacts(person, organisations);
  return !person.headline && !facts.trade && !facts.city && !facts.employer;
}

/**
 * Short row for a passport that has only a name so far: no cover band and no
 * stretched empty body. It says nothing about availability unless the member
 * is open to work: "Not looking for work" would read as a negative fact about
 * someone who has not filled anything in yet.
 */
function SparsePersonCard({
  person,
  trailing,
  heading = "h2",
  surface = "classic",
}: Readonly<{
  person: PublicProfile;
  trailing: ReactNode;
  heading?: "h2" | "h3";
  /** "proof" matches the compact proof cards (shared card surface, static chips). */
  surface?: "classic" | "proof";
}>) {
  const facts = cardFacts(person);
  const href = personPublicHref(person.handle, person.occupationMode);
  const Heading = heading;
  const proof = surface === "proof";
  return (
    <article className={cn(proof ? PROOF_CARD : CARD, "h-auto")}>
      {/*
        The row may wrap so that a connection error from the trailing button gets a line of
        its own. The name block has no basis of its own (flex-1), so nothing else ever wraps.
      */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3">
        <InitialsAvatar
          initials={initialsFromName(person.fullName)}
          hue={hueFromId(person.id)}
          size={48}
          src={person.avatarPath}
          className={cn("shrink-0", proof && "ring-1 ring-border")}
        />
        <div className="min-w-0 flex-1">
          <Heading className="min-w-0 text-base font-semibold leading-6 tracking-[-0.01em] text-foreground">
            <Link href={href} className={cn(CARD_LINK, "block truncate transition-colors duration-150 group-hover:text-brand")}>
              {person.fullName}
            </Link>
          </Heading>
          <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">Passport in progress</p>
        </div>
        <DemoBadge id={person.id} className={cn("shrink-0", !proof && "relative z-10")} />
        {trailing}
      </div>
      <div className={cn("flex flex-wrap items-center gap-1.5 px-4 pb-3 empty:hidden", !proof && "relative z-10")}>
        {facts.verified.map((flag) =>
          proof ? <CheckChip key={flag.kind} flag={flag} /> : <VerificationBadge key={flag.kind} flag={flag} />,
        )}
        {facts.availability ? <AvailabilityBadge status={facts.availability} /> : null}
      </div>
    </article>
  );
}

/** Text half of a person card, shared by both directories. */
function PersonCardBody({
  person,
  organisations,
  avatarSize,
  trailing,
  extra,
}: Readonly<{
  person: PublicProfile;
  organisations?: Record<string, DirectoryOrganisation>;
  avatarSize: number;
  trailing: ReactNode;
  extra?: ReactNode;
}>) {
  const facts = cardFacts(person, organisations);
  const href = personPublicHref(person.handle, person.occupationMode);
  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col px-4 pb-3.5">
        <div className="flex items-end justify-between gap-3" style={{ marginTop: -Math.round(avatarSize / 2) }}>
          <InitialsAvatar
            initials={initialsFromName(person.fullName)}
            hue={hueFromId(person.id)}
            size={avatarSize}
            src={person.avatarPath}
            className="relative z-[1] shadow-[0_1px_3px_rgb(15_23_42/0.16)] ring-[3px] ring-white"
          />
          <DemoBadge id={person.id} className="relative z-10 mb-0.5" />
        </div>
        <h2 className="mt-2.5 min-w-0 text-[17px] font-semibold leading-6 tracking-[-0.015em] text-foreground">
          <Link href={href} className={cn(CARD_LINK, "block truncate transition-colors duration-150 group-hover:text-brand")}>
            {person.fullName}
          </Link>
        </h2>
        {person.headline || facts.trade ? (
          <p className="mt-0.5 line-clamp-2 text-sm leading-5 text-text-secondary">{person.headline ?? facts.trade}</p>
        ) : null}
        <ul className="mt-2.5 space-y-1 empty:hidden">
          <Fact icon={<MapPin aria-hidden />}>{facts.city}</Fact>
          <Fact icon={<Building2 aria-hidden />}>{facts.employer?.name}</Fact>
          <Fact icon={<Languages aria-hidden />}>{facts.languages.join(", ")}</Fact>
          {extra}
        </ul>
        <div className="relative z-10 mt-3 flex flex-wrap items-center gap-1.5 empty:hidden">
          {facts.trade && person.headline ? <Badge variant="outline">{facts.trade}</Badge> : null}
          {facts.verified.map((flag) => (
            <VerificationBadge key={flag.kind} flag={flag} />
          ))}
        </div>
      </div>
      {/* Wraps only to give a connection error from the trailing button a full-width line of its own. */}
      <div className="mt-auto flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border/80 px-4 py-2">
        <div className="relative z-10 min-w-0 flex-1">
          <CardAvailability facts={facts} />
        </div>
        {trailing}
      </div>
    </>
  );
}

/**
 * Passports that have only a name so far, listed after the grid as short rows.
 * As grid cells they sat among full cards at a third of the height and left a
 * hole in the row.
 */
function PassportsInProgress({
  id,
  people,
  trailingFor,
  proofCards = false,
}: Readonly<{
  id: string;
  people: ReadonlyArray<PublicProfile>;
  trailingFor: (person: PublicProfile) => ReactNode;
  proofCards?: boolean;
}>) {
  if (people.length === 0) return null;
  return (
    <section aria-labelledby={id} className="mt-6 min-w-0 first:mt-0">
      <h2 id={id} className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">
        Passports in progress
        <span className="ml-2 text-[13px] font-normal tabular-nums text-muted-foreground">{people.length}</span>
      </h2>
      <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">No public headline, trade or city yet.</p>
      <ul className={cn(proofCards ? PROOF_GRID : GRID, "mt-2.5 gap-2.5 md:gap-3")}>
        {people.map((person) => (
          <li key={person.id} className="min-w-0">
            <SparsePersonCard
              person={person}
              trailing={trailingFor(person)}
              heading="h3"
              surface={proofCards ? "proof" : "classic"}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Quiet "View passport" cue. The card's name link is the real link, so this is hidden from assistive tech. */
function ViewPassportHint() {
  return (
    <span
      aria-hidden
      className="pointer-events-none inline-flex items-center gap-0.5 text-[13px] font-medium text-text-secondary transition-colors duration-150 group-hover:text-brand motion-reduce:transition-none"
    >
      View passport
      <ChevronRight className="size-4" />
    </span>
  );
}

/** Person card with cover band, avatar, public facts and true verification chips. */
export function DirectoryPersonCard({
  person,
  organisations,
  trailing,
  sharedCovers,
}: Readonly<{
  person: PublicProfile;
  organisations?: Record<string, DirectoryOrganisation>;
  trailing?: ReactNode;
  /** From sharedCoverPaths(page). Covers in this set are replaced by the light band. */
  sharedCovers?: ReadonlySet<string>;
}>) {
  return (
    <ProfessionalCard
      person={person}
      organisations={organisations}
      sharedCovers={sharedCovers}
      trailing={trailing ?? <ViewPassportHint />}
    />
  );
}

/** Shared grid for person cards: one column on phones, two on tablets, three on desktop, four on very wide screens. */
export const PEOPLE_GRID_CLASS = GRID;

function ProfessionalCard({
  person,
  organisations,
  trailing,
  sharedCovers,
}: Readonly<{
  person: PublicProfile;
  organisations?: Record<string, DirectoryOrganisation>;
  trailing: ReactNode;
  sharedCovers?: ReadonlySet<string>;
}>) {
  if (isSparse(person, organisations)) return <SparsePersonCard person={person} trailing={trailing} />;
  const cover = personalCover(person, sharedCovers);
  return (
    <article className={CARD}>
      {/* A real cover gets the full band; without one the light band stays short so the card leads with the person. */}
      <PersonMedia
        src={cover}
        alt=""
        className={cn("w-full border-b border-border/70", cover ? "aspect-[16/5]" : "h-[68px]")}
        width={720}
      />
      <PersonCardBody person={person} organisations={organisations} avatarSize={56} trailing={trailing} />
    </article>
  );
}

/** A site photo on a gig worker card. `checked` is a supervisor or brand check, already false for a demonstration record. */
export type DirectoryWorkPhoto = { image_url: string; caption: string | null; checked?: boolean };

/** Icons for the completed checks a directory card can carry (flagsFromProfile). */
const CHECK_ICON: Partial<Record<VerificationFlag["kind"], LucideIcon>> = {
  identity: ShieldCheck,
  employment: Building2,
  trade: BadgeCheck,
};

/**
 * A completed check on the one chip shape, in verify green. It is static, under
 * the card's stretched link, so a tap anywhere on a phone opens the passport;
 * the explanation is part of its accessible name.
 */
function CheckChip({ flag }: Readonly<{ flag: VerificationFlag }>) {
  const Icon = CHECK_ICON[flag.kind] ?? BadgeCheck;
  return (
    <Badge variant="verified">
      <Icon aria-hidden />
      <span className="min-w-0 truncate">{flag.label}</span>
      <span className="sr-only">. {flag.explanation}</span>
    </Badge>
  );
}

/** A skill on a proof card. Green only for a completed check on a live record. */
function SkillChip({ skill, showsChecks }: Readonly<{ skill: ProofSkill; showsChecks: boolean }>) {
  const checked = skill.checked && showsChecks;
  return (
    <Badge variant={checked ? "verified" : "neutral"}>
      {checked ? <BadgeCheck aria-hidden /> : null}
      <span className="min-w-0 truncate">{skill.name}</span>
      {checked ? <span className="sr-only"> (verified skill)</span> : null}
    </Badge>
  );
}

/** Up to three site photos as even thumbnails: evidence in the card, not a cover band. */
function ProofPhotoStrip({ person, photos }: Readonly<{ person: PublicProfile; photos: ReadonlyArray<DirectoryWorkPhoto> }>) {
  return (
    <ul className="grid grid-cols-3 gap-1.5">
      {photos.map((photo, index) => (
        <li key={`${index}-${photo.image_url}`} className="min-w-0">
          <PersonMedia
            src={photo.image_url}
            alt={photo.caption?.trim() || `Site work by ${person.fullName}`}
            className="aspect-[4/3] rounded-lg border border-border/60"
            width={360}
          />
        </li>
      ))}
    </ul>
  );
}

type CardFacts = ReturnType<typeof cardFacts>;

type ProofMeta = { key: string; icon: ReactNode; label: string; text: string };

/** City, years and employer under the name; gig workers add their working languages. */
function proofMeta(person: PublicProfile, facts: CardFacts, directory: DirectoryKey): ProofMeta[] {
  const years = experienceLabel(person.yearsExperience);
  const items: Array<ProofMeta | null> = [
    facts.city ? { key: "city", icon: <MapPin aria-hidden />, label: "Location", text: facts.city } : null,
    years ? { key: "years", icon: <Clock3 aria-hidden />, label: "Experience", text: years } : null,
    facts.employer?.name
      ? { key: "employer", icon: <Building2 aria-hidden />, label: "Organisation", text: facts.employer.name }
      : null,
    // Site crews are hired by the languages they work in; office roles show skills instead.
    directory === "gig-workers" && facts.languages.length > 0
      ? { key: "languages", icon: <Languages aria-hidden />, label: "Languages", text: facts.languages.slice(0, 2).join(", ") }
      : null,
  ];
  return items.filter((item): item is ProofMeta => item !== null);
}

/** Avatar, name (the card's one link), Demo label, headline or trade, and the facts line. */
function ProofHeader({
  person,
  subtitle,
  meta,
}: Readonly<{ person: PublicProfile; subtitle: string | null; meta: ReadonlyArray<ProofMeta> }>) {
  return (
    <div className="flex min-w-0 gap-3">
      <InitialsAvatar
        initials={initialsFromName(person.fullName)}
        hue={hueFromId(person.id)}
        size={56}
        src={person.avatarPath}
        className="ring-1 ring-border"
      />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-start gap-2">
          <h2 className="min-w-0 flex-1 text-base font-semibold leading-6 tracking-[-0.015em] text-foreground">
            <Link
              href={personPublicHref(person.handle, person.occupationMode)}
              className={cn(CARD_LINK, "block truncate transition-colors duration-150 group-hover:text-brand motion-reduce:transition-none")}
            >
              {person.fullName}
            </Link>
          </h2>
          <DemoBadge id={person.id} className="mt-0.5" />
        </div>
        {subtitle ? <p className="mt-0.5 line-clamp-2 text-sm leading-5 text-text-secondary">{subtitle}</p> : null}
        {meta.length > 0 ? (
          <ul className="mt-1.5 flex min-w-0 flex-wrap gap-x-3 gap-y-0.5 text-[13px] leading-5 tabular-nums text-muted-foreground [&_svg]:size-3.5 [&_svg]:shrink-0">
            {meta.map((item) => (
              <li key={item.key} className="flex min-w-0 max-w-full items-center gap-1">
                {item.icon}
                <span className="min-w-0 truncate">
                  <span className="sr-only">{item.label}: </span>
                  {item.text}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

/** Completed checks, then the trade and skills, then one line of counts. Renders nothing when there is none. */
function ProofEvidence({
  checks,
  trade,
  skills,
  showsChecks,
  line,
}: Readonly<{
  checks: ReadonlyArray<VerificationFlag>;
  trade: string | null;
  skills: { shown: ProofSkill[]; more: number };
  showsChecks: boolean;
  line: ReadonlyArray<string>;
}>) {
  const hasChips = checks.length > 0 || Boolean(trade) || skills.shown.length > 0;
  if (!hasChips && line.length === 0) return null;
  return (
    <div className="min-w-0 space-y-2">
      {hasChips ? (
        <ul className="flex min-w-0 flex-wrap items-center gap-1.5">
          {checks.map((flag) => (
            <li key={flag.kind} className="min-w-0 max-w-full">
              <CheckChip flag={flag} />
            </li>
          ))}
          {trade ? (
            <li className="min-w-0 max-w-full">
              <Badge variant="outline">
                <span className="min-w-0 truncate">{trade}</span>
              </Badge>
            </li>
          ) : null}
          {skills.shown.map((item) => (
            <li key={item.name} className="min-w-0 max-w-full">
              <SkillChip skill={item} showsChecks={showsChecks} />
            </li>
          ))}
          {skills.more > 0 ? (
            <li className="text-xs font-medium tabular-nums text-muted-foreground">
              +{skills.more} more
              <span className="sr-only"> {skills.more === 1 ? "skill" : "skills"}</span>
            </li>
          ) : null}
        </ul>
      ) : null}
      {line.length > 0 ? <p className="type-meta">{line.join(" · ")}</p> : null}
    </div>
  );
}

/** Availability on the new chip, or the member's own "not looking"; nothing when they publish neither. */
function CardAvailability({ facts }: Readonly<{ facts: CardFacts }>) {
  if (facts.availability) return <AvailabilityBadge status={facts.availability} />;
  if (facts.notLooking) return <span className="text-xs text-muted-foreground">Not looking for work</span>;
  return null;
}

/**
 * Compact proof card. It leads with the person (photo, name, headline, city,
 * years, employer), then the evidence on record: completed checks, trade and
 * skills, site photos for gig workers, and one line of counts. No cover band,
 * so two or three cards fit a phone screen.
 *
 * `proof` is undefined when the evidence could not be read: the card then says
 * nothing about it rather than showing zeros.
 */
function ProofCard({
  person,
  organisations,
  proof,
  photos = [],
  trailing,
  directory,
}: Readonly<{
  person: PublicProfile;
  organisations?: Record<string, DirectoryOrganisation>;
  proof?: PersonProof;
  /** Site photos, newest first (gig workers). Every one counts; the card shows three. */
  photos?: ReadonlyArray<DirectoryWorkPhoto>;
  trailing: ReactNode;
  directory: DirectoryKey;
}>) {
  const facts = cardFacts(person, organisations);
  const showsChecks = showsRealChecks(person.id);
  const photoCount = photos.length > 0 ? { count: photos.length, checked: photos.filter((photo) => photo.checked === true).length } : null;
  return (
    <article className={PROOF_CARD}>
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4">
        <ProofHeader person={person} subtitle={person.headline?.trim() || facts.trade} meta={proofMeta(person, facts, directory)} />
        {photos.length > 0 ? <ProofPhotoStrip person={person} photos={photos.slice(0, 3)} /> : null}
        <ProofEvidence
          checks={facts.verified}
          trade={distinctTrade(person.headline, facts.trade)}
          skills={skillChips(proof?.skills, SKILL_CHIP_LIMIT, { exclude: facts.trade })}
          showsChecks={showsChecks}
          line={proofLine({ proof, photos: photoCount, showsChecks })}
        />
      </div>
      {/* Wraps only to give a connection error from the trailing button a full-width line of its own. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border/70 px-4 py-2.5">
        <div className="min-w-0 flex-1">
          <CardAvailability facts={facts} />
        </div>
        {trailing}
      </div>
    </article>
  );
}

export async function IdentitiPeopleDirectory({
  title,
  body,
  people,
  organisations,
  query,
  city,
  availability,
  skill,
  path = "/professionals",
  paging = { page: 1, pageSize: people.length || 1 },
  liveCount,
  proofCards = false,
  proof,
}: Readonly<{
  title: string;
  body: string;
  /** One page of people, already limited to this directory's occupations by the query. */
  people: PublicProfile[];
  /** Current employers by organisation id. Shown only when the member's experience is public. */
  organisations?: Record<string, DirectoryOrganisation>;
  query?: string;
  city?: string;
  availability?: string;
  skill?: string;
  path?: string;
  paging?: DirectoryPaging;
  /** Live (non-demonstration) passports in this directory, for the masthead. Null or absent: no number. */
  liveCount?: number | null;
  /** Compact proof cards (switch discovery-people-proof-cards). Off: the cover-band cards. */
  proofCards?: boolean;
  /** Evidence by profile id for the proof cards. Null when it could not be read. */
  proof?: PeopleProof | null;
}>) {
  const session = await getAuthContext();
  const states = await getConnectionStates(session.userId, people.map((person) => person.id));
  const filtered = Boolean(query || city || availability || skill);
  const pastEnd = paging.page > 1 && people.length === 0;
  const total = paging.total;
  const sharedCovers = sharedCoverPaths(people);
  const proofFor = (person: PublicProfile) => (proofCards ? proof?.[person.id] : undefined);
  // Name-only passports collect after the full cards, each group still A to Z. Evidence on record keeps a full card.
  const { first: complete, second: inProgress } = partition(
    people,
    (person) => isSparse(person, organisations) && !hasProof(proofFor(person)),
  );
  const trailingFor = (person: PublicProfile) =>
    session.userId && session.userId !== person.id ? (
      // Connect, Respond, Withdraw, or Message once connected (messaging-connection-row-actions).
      // Its buttons are 44px on phones; the wrapper keeps them above the card's stretched link.
      <span className="relative z-10 shrink-0">
        <PersonRowAction profileId={person.id} name={person.fullName} initialState={states.get(person.id) ?? "connect"} />
      </span>
    ) : (
      <ViewPassportHint />
    );
  return (
    <div className="min-w-0 space-y-4 pb-2 sm:space-y-5">
      <PeopleMasthead
        active="professionals"
        title={title}
        body={body}
        countLine={directoryCountLine({
          live: liveCount,
          listed: total ?? people.length,
          listedIsTotal: typeof total === "number",
          filtered,
        })}
      />
      <PeopleDirectoryToolbar
        path={path}
        values={{ query, skill, city, availability }}
        skillLabel="Skill or role"
        searchPlaceholder="Name or headline"
      />
      <ResultSummary count={people.length} total={total} page={paging.page} noun={["professional", "professionals"]} filtered={filtered} />
      <div className="min-w-0">
        {pastEnd ? (
          <PastLastPage firstPage={listPageHref(path, { q: query, skill, city, availability })} />
        ) : people.length === 0 ? (
          <NoPeople
            path={path}
            filtered={filtered}
            nounPlural="professionals"
            emptyBody="Published professional passports appear here with headline, city and labelled verification."
          />
        ) : (
          <>
            {complete.length > 0 ? (
              <ul aria-label={title} className={proofCards ? PROOF_GRID : GRID}>
                {complete.map((person) => (
                  <li key={person.id} className="min-w-0">
                    {proofCards ? (
                      <ProofCard
                        person={person}
                        organisations={organisations}
                        proof={proofFor(person)}
                        trailing={trailingFor(person)}
                        directory="professionals"
                      />
                    ) : (
                      <ProfessionalCard
                        person={person}
                        organisations={organisations}
                        sharedCovers={sharedCovers}
                        trailing={trailingFor(person)}
                      />
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
            <PassportsInProgress
              id="professionals-in-progress"
              people={inProgress}
              trailingFor={trailingFor}
              proofCards={proofCards}
            />
          </>
        )}
        <PageNav
          path={path}
          page={paging.page}
          total={paging.total}
          pageSize={paging.pageSize}
          hasMore={hasMorePages({ page: paging.page, pageSize: paging.pageSize, total: paging.total, received: people.length })}
          params={{ q: query, skill, city, availability }}
        />
      </div>
    </div>
  );
}

export function GigWorkerDirectory({
  people,
  portfolios,
  organisations,
  query,
  city,
  availability,
  skill,
  path = "/gig-workers",
  paging = { page: 1, pageSize: people.length || 1 },
  photosUnavailable = false,
  liveCount,
  proofCards = false,
  proof,
}: Readonly<{
  /** One page of gig workers, already limited to gig occupations by the query. */
  people: PublicProfile[];
  portfolios: Record<string, DirectoryWorkPhoto[]>;
  /** True when the site-photo read failed, so cards without photos are not read as "has none". */
  photosUnavailable?: boolean;
  /** Current employers by organisation id. Shown only when the member's experience is public. */
  organisations?: Record<string, DirectoryOrganisation>;
  query?: string;
  city?: string;
  availability?: string;
  skill?: string;
  path?: string;
  paging?: DirectoryPaging;
  /** Live (non-demonstration) passports in this directory, for the masthead. Null or absent: no number. */
  liveCount?: number | null;
  /** Compact proof cards (switch discovery-people-proof-cards). Off: the photo-band cards. */
  proofCards?: boolean;
  /** Evidence by profile id for the proof cards. Null when it could not be read. */
  proof?: PeopleProof | null;
}>) {
  const workers = people;
  const filtered = Boolean(query || city || availability || skill);
  const pastEnd = paging.page > 1 && workers.length === 0;
  const total = paging.total;
  const sharedCovers = sharedCoverPaths(workers);
  const proofFor = (person: PublicProfile) => (proofCards ? proof?.[person.id] : undefined);
  // A worker with a site photo or other evidence always gets a full card; name-only passports collect after the grid.
  const { first: complete, second: inProgress } = partition(
    workers,
    (person) =>
      (portfolios[person.id]?.length ?? 0) === 0 && isSparse(person, organisations) && !hasProof(proofFor(person)),
  );
  return (
    <div className="min-w-0 space-y-4 pb-2 sm:space-y-5">
      <PeopleMasthead
        active="gig-workers"
        title="Gig workers"
        body="Tradespeople and site crews, shown by the work they have photographed, their trade and when they are free."
        countLine={directoryCountLine({
          live: liveCount,
          listed: total ?? workers.length,
          listedIsTotal: typeof total === "number",
          filtered,
        })}
      />
      <PeopleDirectoryToolbar
        path={path}
        values={{ query, skill, city, availability }}
        skillLabel="Trade"
        searchPlaceholder="Name or headline"
      />
      <ResultSummary count={workers.length} total={total} page={paging.page} noun={["gig worker", "gig workers"]} filtered={filtered} />
      {photosUnavailable && workers.length > 0 ? (
        <p className="rounded-lg border border-border bg-white px-3.5 py-2.5 text-[13px] leading-5 text-text-secondary" role="status">
          Site photos could not be loaded just now, so cards are shown without them. Reload the page to try again.
        </p>
      ) : null}
      <div className="min-w-0">
        {pastEnd ? (
          <PastLastPage firstPage={listPageHref(path, { q: query, skill, city, availability })} />
        ) : workers.length === 0 ? (
          <NoPeople
            path={path}
            filtered={filtered}
            nounPlural="gig workers"
            emptyBody="Published worker passports appear here with trade, city and site photos."
          />
        ) : (
          <>
            {complete.length > 0 ? (
              <ul aria-label="Gig workers" className={proofCards ? PROOF_GRID : GRID}>
                {complete.map((person) => (
                  <li key={person.id} className="min-w-0">
                    {proofCards ? (
                      <ProofCard
                        person={person}
                        organisations={organisations}
                        proof={proofFor(person)}
                        photos={portfolios[person.id] ?? []}
                        trailing={<ViewPassportHint />}
                        directory="gig-workers"
                      />
                    ) : (
                      <GigWorkerTile
                        person={person}
                        photos={portfolios[person.id] ?? []}
                        organisations={organisations}
                        sharedCovers={sharedCovers}
                      />
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
            <PassportsInProgress
              id="gig-workers-in-progress"
              people={inProgress}
              trailingFor={() => <ViewPassportHint />}
              proofCards={proofCards}
            />
          </>
        )}
        <PageNav
          path={path}
          page={paging.page}
          total={paging.total}
          pageSize={paging.pageSize}
          hasMore={hasMorePages({ page: paging.page, pageSize: paging.pageSize, total: paging.total, received: workers.length })}
          params={{ q: query, skill, city, availability }}
        />
      </div>
    </div>
  );
}

/**
 * Work photos lead; the member's cover stands in when there are none. With
 * neither, the card keeps the short light band of a professional card instead
 * of a tall empty frame.
 */
function GigWorkerMedia({
  person,
  photos,
  sharedCovers,
}: Readonly<{ person: PublicProfile; photos: DirectoryWorkPhoto[]; sharedCovers?: ReadonlySet<string> }>) {
  const frame = "aspect-[16/10] w-full border-b border-border/70";
  const altFor = (photo: DirectoryWorkPhoto) => photo.caption || `Site work by ${person.fullName}`;
  if (photos.length >= 3) {
    return (
      <div className={cn(frame, "grid grid-cols-3 grid-rows-2 gap-px bg-border")}>
        <PersonMedia src={photos[0].image_url} alt={altFor(photos[0])} className="col-span-2 row-span-2" width={720} />
        <PersonMedia src={photos[1].image_url} alt={altFor(photos[1])} width={360} />
        <PersonMedia src={photos[2].image_url} alt={altFor(photos[2])} width={360} />
      </div>
    );
  }
  if (photos.length > 0) {
    return <PersonMedia src={photos[0].image_url} alt={altFor(photos[0])} className={frame} width={720} />;
  }
  const cover = personalCover(person, sharedCovers);
  return (
    <PersonMedia
      src={cover}
      alt=""
      className={cover ? frame : "h-[68px] w-full border-b border-border/70"}
      width={720}
    />
  );
}

function GigWorkerTile({
  person,
  photos,
  organisations,
  sharedCovers,
}: Readonly<{
  person: PublicProfile;
  photos: DirectoryWorkPhoto[];
  organisations?: Record<string, DirectoryOrganisation>;
  sharedCovers?: ReadonlySet<string>;
}>) {
  const shown = photos.slice(0, 3);
  const caption = photos[0]?.caption?.trim();
  if (photos.length === 0 && isSparse(person, organisations)) {
    return <SparsePersonCard person={person} trailing={<ViewPassportHint />} />;
  }
  return (
    <article className={CARD}>
      <GigWorkerMedia person={person} photos={shown} sharedCovers={sharedCovers} />
      <PersonCardBody
        person={person}
        organisations={organisations}
        avatarSize={56}
        trailing={<ViewPassportHint />}
        extra={
          photos.length > 0 ? (
            <Fact icon={<Images aria-hidden />}>
              {photos.length === 1 && caption
                ? `Site photo: ${caption}`
                : `${photos.length} site ${photos.length === 1 ? "photo" : "photos"}`}
            </Fact>
          ) : null
        }
      />
    </article>
  );
}
