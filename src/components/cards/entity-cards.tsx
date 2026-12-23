import Link from "next/link";
import type { ReactNode } from "react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Building2, ChevronRight } from "lucide-react";
import { AvailabilityBadge, VerificationBadge } from "@/components/identity/verification";
import { InitialsAvatar, OrgMonogram } from "@/components/identity/visuals";
import { PhotoFrame } from "@/components/identity/media-photo";
import { PersonRowAction } from "@/features/network/person-row-action";
import { Badge } from "@/components/ui/badge";
import {
  DIRECTORY_ABOVE,
  DIRECTORY_ROW,
  DIRECTORY_ROW_LINKED,
  DIRECTORY_STRETCH,
  DIRECTORY_TITLE,
  DIRECTORY_TITLE_WRAP,
  DirectoryMeta,
  DirectoryTrailing,
} from "@/components/cards/directory-list";
import { gigFacts, jobFacts } from "@/lib/domain/opening-facts";
import { flagsFromProfile, headerFlags } from "@/lib/domain/verification";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { organisationTypeLabel } from "@/lib/domain/org-config";
import { audienceAllows, publicViewer } from "@/lib/domain/visibility";
import type {
  GigPost,
  JobPost,
  OrgService,
  Organisation,
  PublicProfile,
  NetworkProject,
} from "@/lib/types/identity";
import type { PassportComponent } from "@/lib/domain/passport-strength";
import { brandPublicHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { servicePricingLabel } from "@/features/company/service-pricing";
import { meaningfulSummary, showsRealChecks } from "@/features/identiti/directory-shared";
import { projectTypeLabel } from "@/features/projects/project-card";
import { passportItemHref } from "@/lib/domain/passport-links";
import { postedAgo } from "@/lib/domain/posted-ago";
import { projectStatusLabel } from "@/lib/domain/project-directory";
import { cn } from "@/lib/utils";

const PASSPORT_STATUS_LABEL = {
  verified: "Verified",
  present: "Present",
  not_provided: "Not provided",
} as const;

/* ------------------------------------------------------------------------ */
/* Dense directory chrome (shared). Legacy CARD_* aliases keep older        */
/* feature imports working while pointing at row styles.                    */
/* ------------------------------------------------------------------------ */

/** @deprecated Prefer DIRECTORY_ROW */
export const CARD_SHELL = DIRECTORY_ROW;
/** @deprecated Prefer DIRECTORY_ROW_LINKED */
export const CARD_SHELL_LINKED = DIRECTORY_ROW_LINKED;
/** @deprecated Prefer DIRECTORY_TITLE */
export const CARD_TITLE = DIRECTORY_TITLE;
/** @deprecated Prefer DIRECTORY_STRETCH */
export const STRETCHED_LINK = DIRECTORY_STRETCH;
/** @deprecated Prefer DIRECTORY_ABOVE */
export const ABOVE_LINK = DIRECTORY_ABOVE;

/**
 * Card-safe public facts for a person. Directory and list queries return
 * profiles without applying per-field visibility, so cards only show location,
 * availability and preferred roles when the member made them public.
 *
 * The trade is the member's first preferred role. profiles.classification is a
 * workforce arrangement (Employee, Contract, Gig worker), not a trade, so it is
 * never shown as one (see src/lib/hire/taxonomy.ts).
 */
export function publicCardFacts(profile: PublicProfile) {
  const viewer = publicViewer();
  const locationPublic = audienceAllows(profile.locationVisibleTo, viewer);
  const availabilityPublic = audienceAllows(profile.availabilityVisibleTo, viewer);
  return {
    city: locationPublic ? profile.city : null,
    availability:
      availabilityPublic && profile.availabilityStatus !== "not_looking" ? profile.availabilityStatus : null,
    trade: availabilityPublic ? profile.preferredRoles[0] ?? null : null,
  };
}

/** One quiet line of metadata. Empty items are dropped. */
export function CardMeta({
  items,
  className,
}: Readonly<{ items: Array<{ key: string; icon?: ReactNode; label: ReactNode } | null | false>; className?: string }>) {
  const visible = items.filter((item): item is { key: string; icon?: ReactNode; label: ReactNode } =>
    Boolean(item && item.label),
  );
  if (visible.length === 0) return null;
  return (
    <p className={cn("type-meta flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1", className)}>
      {visible.map((item) => (
        <span key={item.key} className="inline-flex min-w-0 items-center gap-1">
          {item.icon}
          <span className="min-w-0 break-words">{item.label}</span>
        </span>
      ))}
    </p>
  );
}

/** Quiet fact chips (city, contract type, experience...) used on job and gig rows. */
const FACT_CHIP =
  "rounded-md bg-[color-mix(in_srgb,var(--foreground)_4.5%,white)] px-1.5 py-0.5 text-xs leading-5 text-text-secondary tabular-nums";

/** Organisation line above a role title: sentence case, muted, never shouting. */
const ORG_LINE = "truncate text-[13px] leading-5 text-muted-foreground";

/**
 * Square monogram for the organisation behind a role. Real logos are not on JobPost/GigPost.
 * Initials come from the shared OrgMonogram so an organisation reads the same on every page.
 */
function RoleOrgMonogram({ name }: Readonly<{ name: string }>) {
  return <OrgMonogram name={name} size={40} className="mt-0.5 sm:mt-0" />;
}

function humanize(value: string) {
  return value.replaceAll("_", " ");
}

const EMPLOYMENT_LABEL: Record<string, string> = {
  permanent: "Permanent",
  contract: "Contract",
  part_time: "Part time",
  temporary: "Temporary",
  internship: "Internship",
};

function employmentLabel(value: string) {
  return EMPLOYMENT_LABEL[value] ?? humanize(value);
}

export function PersonCard({
  profile,
  connectionState,
  trailing,
  manageConnection = false,
}: {
  profile: PublicProfile;
  /** Leave out to use what the page shell knows about the signed-in person's connections. */
  connectionState?: "connect" | "pending" | "incoming" | "connected";
  following?: boolean;
  /**
   * Replaces the connection action at the end of the row. Pass null when the row's
   * own controls sit elsewhere (for example Accept and Decline under a request).
   */
  trailing?: ReactNode;
  /** On the member's own connection list: Message plus a menu with Remove connection. */
  manageConnection?: boolean;
}) {
  // A demonstration record is fictional: nothing was checked, so no verification chip beside its Demo label.
  const flags = showsRealChecks(profile.id) ? headerFlags(flagsFromProfile(profile)) : [];
  const facts = publicCardFacts(profile);
  const href = personPublicHref(profile.handle, profile.occupationMode);
  return (
    <article className={DIRECTORY_ROW_LINKED}>
      <InitialsAvatar
        initials={initialsFromName(profile.fullName)}
        hue={hueFromId(profile.id)}
        size={44}
        src={profile.avatarPath}
      />
      <div className="min-w-0 flex-1">
        <Link href={href} className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH)}>
          {profile.fullName}
        </Link>
        <p className="mt-0.5 line-clamp-2 text-sm leading-5 text-text-secondary sm:line-clamp-1">{profile.headline ?? "Professional"}</p>
        <DirectoryMeta items={[facts.city, facts.trade]} />
        <div className={cn("mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden", DIRECTORY_ABOVE)}>
          <DemoBadge id={profile.id} />
          {facts.availability ? <AvailabilityBadge status={facts.availability} /> : null}
          {/* The first check is always named; a second one is icon-only on phones and named from sm up. */}
          {flags.slice(0, 2).map((v, index) => (
            <VerificationBadge key={v.kind} flag={v} compact={index > 0} />
          ))}
        </div>
      </div>
      <PersonTrailing profile={profile} connectionState={connectionState} trailing={trailing} manage={manageConnection} />
    </article>
  );
}

/** The end of a person row: the caller's own control, nothing but the chevron, or the connection action. */
function PersonTrailing({
  profile,
  connectionState,
  trailing,
  manage,
}: Readonly<{
  profile: PublicProfile;
  connectionState?: "connect" | "pending" | "incoming" | "connected";
  trailing: ReactNode | undefined;
  manage: boolean;
}>) {
  if (trailing === null) return <DirectoryTrailing />;
  if (trailing !== undefined) return <DirectoryTrailing showChevron={false}>{trailing}</DirectoryTrailing>;
  return (
    <DirectoryTrailing showChevron={!connectionState || connectionState === "connect"}>
      {/* Beside the text, so Message is icon-only on phones and the status chips keep one line. */}
      <PersonRowAction profileId={profile.id} name={profile.fullName} initialState={connectionState} manage={manage} compactMessage />
    </DirectoryTrailing>
  );
}

export function CompanyCard({ org }: { org: Organisation; following?: boolean }) {
  const href = brandPublicHref(org.passportKind ?? "other", org.slug);
  // Seed filler on demonstration records ("Fictional other for...") says nothing; skip it.
  const tagline = meaningfulSummary(org.tagline);
  return (
    <article className={DIRECTORY_ROW_LINKED}>
      <OrgMonogram name={org.name} size={44} src={org.logoPath} />
      <div className="min-w-0 flex-1">
        <Link href={href} className={cn(DIRECTORY_TITLE_WRAP, DIRECTORY_STRETCH)}>
          {org.name}
        </Link>
        <DirectoryMeta items={[organisationTypeLabel(org.type), org.industry, org.city]} />
        {tagline ? <p className="mt-0.5 line-clamp-1 text-sm leading-5 text-text-secondary">{tagline}</p> : null}
      </div>
      <DirectoryTrailing>
        <DemoBadge id={org.id} />
      </DirectoryTrailing>
    </article>
  );
}

/** Careers listing card: the organisation's monogram, the role and its facts, and a View role action. */
export function CareerJobRow({
  job,
  organisationName,
  hrefBase = "/careers",
  sharedSkills = [],
}: Readonly<{
  job: JobPost;
  organisationName?: string;
  hrefBase?: "/jobs" | "/careers";
  sharedSkills?: string[];
}>) {
  const known = jobFacts(job);
  const facts = [known.city, employmentLabel(job.employmentType), known.experience, known.pay].filter(
    (item): item is string => Boolean(item),
  );
  // The app's own relative time, as on the job boards: "Posted 7 hours ago", never "about".
  const posted = postedAgo(job.createdAt);
  return (
    <Link
      href={`${hrefBase}/${job.id}`}
      className="group grid gap-3 rounded-2xl border border-border bg-white p-4 shadow-[var(--shadow-card)] transition-[border-color,box-shadow] hover:border-brand/25 hover:shadow-[var(--shadow-md)] sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-start sm:gap-4 sm:p-5"
    >
      {/* The shared OrgMonogram, so an organisation reads the same on every page. */}
      <OrgMonogram name={organisationName} size={48} />
      <div className="min-w-0">
        <p className={ORG_LINE}>{organisationName ?? "Organisation"}</p>
        <p className="mt-0.5 break-words text-base font-semibold tracking-[-0.015em] text-foreground transition-colors group-hover:text-brand sm:text-[17px]">
          {job.title}
        </p>
        {facts.length > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {facts.map((fact, index) => (
              <li key={`${index}-${fact}`} className={FACT_CHIP}>
                {fact}
              </li>
            ))}
          </ul>
        ) : null}
        {job.skills.length > 0 ? (
          <p className="mt-1 line-clamp-1 text-sm text-text-secondary sm:mt-1.5">
            Skills: {job.skills.slice(0, 5).join(", ")}
            {job.skills.length > 5 ? ` +${job.skills.length - 5}` : ""}
          </p>
        ) : null}
        {sharedSkills.length > 0 ? (
          <p className="mt-1 text-xs leading-5 text-text-secondary sm:mt-1.5">
            Overlaps your passport: {sharedSkills.slice(0, 3).join(", ")}
            {sharedSkills.length > 3 ? ` +${sharedSkills.length - 3}` : ""}
          </p>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col items-start gap-2 sm:items-end sm:text-right">
        <span className="flex flex-wrap items-center gap-1.5 sm:justify-end">
          <DemoBadge id={job.id} />
          <Badge variant={job.closedAt ? "muted" : "success"}>{job.closedAt ? "Closed" : "Open"}</Badge>
        </span>
        {posted ? <p className="type-meta">Posted {posted.toLowerCase()}</p> : null}
        <span className="inline-flex items-center gap-1 rounded-full bg-brand px-3 py-1.5 text-sm font-medium text-white">
          View role
          <ChevronRight className="size-3.5" aria-hidden />
        </span>
      </div>
    </Link>
  );
}

export function JobCard({
  job,
  organisationName,
  hrefBase = "/jobs",
  sharedSkills = [],
}: Readonly<{
  job: JobPost;
  organisationName?: string;
  hrefBase?: "/jobs" | "/careers";
  sharedSkills?: string[];
}>) {
  const known = jobFacts(job);
  // Same wording as the job boards and the Saved footer ("Saved 7 hours ago"), never "about".
  const posted = postedAgo(job.createdAt);
  return (
    <article className={cn(DIRECTORY_ROW_LINKED, "sm:items-start")}>
      {organisationName ? <RoleOrgMonogram name={organisationName} /> : null}
      <div className="min-w-0 flex-1">
        <Link href={`${hrefBase}/${job.id}`} className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH, "whitespace-normal")}>
          {job.title}
        </Link>
        {organisationName ? <p className={ORG_LINE}>{organisationName}</p> : null}
        <ul className={cn("mt-1.5 flex flex-wrap gap-1.5 empty:hidden", DIRECTORY_ABOVE)}>
          {[known.city, employmentLabel(job.employmentType), known.experience, known.pay]
            .filter((item): item is string => Boolean(item))
            .map((fact, index) => (
              <li key={`${index}-${fact}`} className={FACT_CHIP}>
                {fact}
              </li>
            ))}
        </ul>
        {job.skills.length > 0 ? (
          <p className={cn("mt-1.5 line-clamp-1 text-[13px] leading-5 text-text-secondary", DIRECTORY_ABOVE)}>
            {job.skills.slice(0, 4).join(", ")}
            {job.skills.length > 4 ? ` +${job.skills.length - 4}` : ""}
          </p>
        ) : null}
        {sharedSkills.length > 0 ? (
          <p className="mt-1 text-xs text-text-secondary">
            Overlaps your passport: {sharedSkills.slice(0, 3).join(", ")}
            {sharedSkills.length > 3 ? ` +${sharedSkills.length - 3}` : ""}
          </p>
        ) : null}
        {posted ? <p className="type-meta mt-1">Posted {posted.toLowerCase()}</p> : null}
        <div className={cn("mt-1.5 empty:hidden sm:hidden", DIRECTORY_ABOVE)}>
          <DemoBadge id={job.id} />
        </div>
      </div>
      <DirectoryTrailing>
        <span className="hidden empty:hidden sm:inline-flex">
          <DemoBadge id={job.id} />
        </span>
        <Badge variant={job.closedAt ? "muted" : "success"}>{job.closedAt ? "Closed" : "Open"}</Badge>
      </DirectoryTrailing>
    </article>
  );
}

export function GigCard({
  gig,
  organisationName,
  sharedSkills = [],
}: {
  gig: GigPost;
  organisationName?: string;
  sharedSkills?: string[];
}) {
  // Same wording and the same filler rule as the gig board (lib/domain/opening-facts.ts).
  const known = gigFacts(gig);
  const facts = [
    known.trade,
    known.shift,
    // A full gig says so in its status badge.
    known.full ? null : known.seats,
    known.duration,
    known.start,
    [known.site, known.distance].filter(Boolean).join(" · "),
  ].filter((item): item is string => Boolean(item));
  return (
    <article className={cn(DIRECTORY_ROW_LINKED, "sm:items-start")}>
      {organisationName ? <RoleOrgMonogram name={organisationName} /> : null}
      <div className="min-w-0 flex-1">
        <Link href={`/gigs/${gig.id}`} className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH, "whitespace-normal")}>
          {gig.title}
        </Link>
        {organisationName ? <p className={ORG_LINE}>{organisationName}</p> : null}
        {facts.length > 0 ? (
          <ul className={cn("mt-1.5 flex flex-wrap gap-1.5", DIRECTORY_ABOVE)}>
            {facts.map((fact, index) => (
              <li key={`${index}-${fact}`} className={FACT_CHIP}>
                {fact}
              </li>
            ))}
          </ul>
        ) : null}
        {known.pay ? (
          <p className={cn("mt-1.5 text-sm font-semibold tabular-nums text-foreground", DIRECTORY_ABOVE)}>{known.pay}</p>
        ) : null}
        {sharedSkills.length > 0 ? (
          <p className="mt-1 text-xs text-text-secondary">
            Names a skill from your passport: {sharedSkills.join(", ")}
          </p>
        ) : null}
        <div className={cn("mt-1.5 empty:hidden sm:hidden", DIRECTORY_ABOVE)}>
          <DemoBadge id={gig.id} />
        </div>
      </div>
      <DirectoryTrailing>
        <span className="hidden empty:hidden sm:inline-flex">
          <DemoBadge id={gig.id} />
        </span>
        <Badge variant={gig.closedAt ? "muted" : gig.seats === 0 ? "warning" : "success"}>
          {gig.closedAt ? "Closed" : gig.seats === 0 ? "Full" : "Open"}
        </Badge>
      </DirectoryTrailing>
    </article>
  );
}

export function ProjectCard({ project, roleTitle }: { project: NetworkProject; roleTitle?: string }) {
  const place = [project.locality, project.city].filter(Boolean).join(", ");
  return (
    <article className={DIRECTORY_ROW_LINKED}>
      {/* Real project cover when one is on file; a quiet monogram tile otherwise. */}
      <PhotoFrame
        src={project.coverImageUrl}
        alt=""
        fallbackLabel={project.name}
        className="aspect-[4/3] w-16 shrink-0 rounded-lg border border-border sm:w-[4.5rem]"
      />
      <div className="min-w-0 flex-1">
        <Link href={`/projects/${project.slug}`} className={cn(DIRECTORY_TITLE_WRAP, DIRECTORY_STRETCH)}>
          {project.name}
        </Link>
        {roleTitle ? <p className="mt-0.5 line-clamp-1 text-sm text-text-secondary">{roleTitle}</p> : null}
        <DirectoryMeta items={[place, project.type ? projectTypeLabel(project.type) : null]} />
        <div className={cn("mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden", DIRECTORY_ABOVE)}>
          <DemoBadge id={project.id} />
          {project.status ? <Badge variant="muted">{projectStatusLabel(project.status)}</Badge> : null}
          {project.verified && showsRealChecks(project.id) ? <Badge variant="verify">Verified</Badge> : null}
        </div>
      </div>
      <DirectoryTrailing />
    </article>
  );
}

export function ServiceCard({
  service,
  fullDescription = false,
}: {
  service: OrgService;
  /**
   * The whole description, wrapped, for a row that is the record itself (an organisation's
   * own service list) rather than a link to it: there is nowhere else to read the rest.
   */
  fullDescription?: boolean;
}) {
  const href = service.organisationSlug
    ? brandPublicHref(service.passportKind ?? "other", service.organisationSlug)
    : null;
  return (
    // With a description over several lines the icon stays level with the name, as on job rows.
    <article className={cn(href ? DIRECTORY_ROW_LINKED : DIRECTORY_ROW, fullDescription && "sm:items-start")}>
      <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-secondary text-brand">
        <Building2 className="size-5" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        {href ? (
          <Link href={href} className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH)}>
            {service.name}
          </Link>
        ) : (
          <p className={DIRECTORY_TITLE}>{service.name}</p>
        )}
        {service.organisationName ? <p className={ORG_LINE}>{service.organisationName}</p> : null}
        {service.description ? (
          <p className={cn("mt-0.5 text-sm text-text-secondary", fullDescription ? "break-words text-pretty" : "line-clamp-1")}>
            {service.description}
          </p>
        ) : null}
        <DirectoryMeta
          items={[
            servicePricingLabel(service.pricingModel),
            service.locations.length > 0 ? service.locations.slice(0, 3).join(" · ") : null,
          ]}
        />
      </div>
      {href ? <DirectoryTrailing /> : null}
    </article>
  );
}

export function ProfileMiniCard({ profile }: { profile: PublicProfile }) {
  const facts = publicCardFacts(profile);
  const href = personPublicHref(profile.handle, profile.occupationMode);
  return (
    <article className={DIRECTORY_ROW_LINKED}>
      <InitialsAvatar
        initials={initialsFromName(profile.fullName)}
        hue={hueFromId(profile.id)}
        size={40}
        src={profile.avatarPath}
      />
      <div className="min-w-0 flex-1">
        <Link href={href} className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH)}>
          {profile.fullName}
        </Link>
        {profile.headline ? (
          <p className="mt-0.5 line-clamp-1 text-sm leading-5 text-text-secondary">{profile.headline}</p>
        ) : null}
        <div className={cn("mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden", DIRECTORY_ABOVE)}>
          <DemoBadge id={profile.id} />
          {facts.availability ? <AvailabilityBadge status={facts.availability} /> : null}
        </div>
      </div>
      <DirectoryTrailing />
    </article>
  );
}

export function PassportStrength({
  completeness,
  components,
  hrefFor,
  hidePercent = false,
}: {
  completeness: number;
  components: PassportComponent[];
  hrefFor?: (id: string) => string;
  /** Leave out "X% of sections present" when a section read failed: a share of an incomplete read is not a fact. */
  hidePercent?: boolean;
}) {
  const verifiedCount = components.filter((c) => c.status === "verified").length;
  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-card)] sm:p-5">
      <p className="type-micro text-brand">Passport evidence</p>
      <h2 className="mt-1 type-section sm:text-xl">Professional passport</h2>
      <p className="mt-1.5 text-sm leading-6 text-text-secondary sm:mt-2">
        Labelled professional information where a check has completed — not a hidden score.
      </p>
      <p className="mt-1 text-sm text-text-secondary sm:mt-1.5">
        {hidePercent ? `${verifiedCount} verified.` : `${verifiedCount} verified · ${completeness}% of sections present.`}
      </p>
      <ul className="mt-2.5 grid gap-1.5 sm:mt-3 sm:grid-cols-2 sm:gap-2">
        {components.map((c) => (
          <li key={c.id}>
            <Link
              href={hrefFor?.(c.id) ?? passportItemHref(c)}
              className="pressable flex min-h-11 items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-sm hover:border-brand/40 sm:min-h-10"
            >
              <span className="min-w-0 truncate font-medium">{c.label}</span>
              <span
                className={cn(
                  "shrink-0 text-[11px] font-semibold tracking-wide uppercase",
                  c.status === "verified" && "text-verify",
                  c.status === "present" && "text-brand",
                  c.status === "not_provided" && "text-muted-foreground",
                )}
              >
                {PASSPORT_STATUS_LABEL[c.status]}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function provenanceLabel(source?: "organisation" | "project_record" | "vertex") {
  if (source === "organisation") return "Verified by organisation";
  if (source === "project_record") return "Derived from verified project record";
  return "Derived from verified operational record";
}

export function ServiceLedger({
  rows,
}: {
  rows: {
    id: string;
    projectName: string;
    organisationName: string;
    role: string;
    startLabel: string | null;
    endLabel: string | null;
    verifiedShifts: number | null;
    rating: number | null;
    verificationSource?: "organisation" | "project_record" | "vertex";
  }[];
}) {
  return (
    <ol className="relative space-y-4 border-l border-border pl-5 sm:space-y-5">
      {rows.map((row) => (
        <li key={row.id}>
          <span className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full bg-brand ring-4 ring-white" aria-hidden />
          <p className="text-sm font-semibold">{row.projectName}</p>
          <p className="text-xs text-muted-foreground">
            {row.organisationName} · {row.role}
            {row.startLabel ? ` · ${row.startLabel}` : ""}
            {row.endLabel ? `–${row.endLabel}` : ""}
          </p>
          <p className="mt-1 text-xs font-medium text-verify">{provenanceLabel(row.verificationSource)}</p>
          {row.verifiedShifts != null ? (
            <p className="mt-1 text-sm">{row.verifiedShifts} verified shifts</p>
          ) : null}
          {row.rating != null ? <p className="text-sm">Rating {row.rating}</p> : null}
        </li>
      ))}
    </ol>
  );
}
