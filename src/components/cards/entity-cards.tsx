import Link from "next/link";
import type { ReactNode } from "react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Building2, ChevronRight } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { AvailabilityBadge, VerificationBadge } from "@/components/identity/verification";
import { InitialsAvatar } from "@/components/identity/visuals";
import { ConnectionButton } from "@/components/identity/network-buttons";
import { Badge } from "@/components/ui/badge";
import {
  DIRECTORY_ABOVE,
  DIRECTORY_ROW,
  DIRECTORY_ROW_LINKED,
  DIRECTORY_STRETCH,
  DIRECTORY_TITLE,
  DirectoryMeta,
  DirectoryTrailing,
} from "@/components/cards/directory-list";
import { flagsFromProfile, headerFlags } from "@/lib/domain/verification";
import { classificationLabel } from "@/lib/domain/classification";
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
import { cn } from "@/lib/utils";

const PASSPORT_HREF: Record<string, string> = {
  identity: "/passport?section=identity",
  headline: "/passport?section=identity",
  location: "/passport?section=availability",
  education: "/passport?section=education",
  employment: "/passport?section=employment",
  skills: "/passport?section=skills",
  credentials: "/passport?section=credentials",
  projects: "/passport?section=projects",
  references: "/passport?section=references",
};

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
 */
export function publicCardFacts(profile: PublicProfile) {
  const viewer = publicViewer();
  const locationPublic = audienceAllows(profile.locationVisibleTo, viewer);
  const availabilityPublic = audienceAllows(profile.availabilityVisibleTo, viewer);
  return {
    city: locationPublic ? profile.city : null,
    availability:
      availabilityPublic && profile.availabilityStatus !== "not_looking" ? profile.availabilityStatus : null,
    trade: classificationLabel(profile.classification) ?? (availabilityPublic ? profile.preferredRoles[0] ?? null : null),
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
  connectionState = "connect",
}: {
  profile: PublicProfile;
  connectionState?: "connect" | "pending" | "incoming" | "connected";
  following?: boolean;
}) {
  const flags = headerFlags(flagsFromProfile(profile));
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
        <p className="mt-0.5 line-clamp-1 text-sm text-text-secondary">{profile.headline ?? "Professional"}</p>
        <DirectoryMeta items={[facts.city, facts.trade]} />
        <div className={cn("mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden", DIRECTORY_ABOVE)}>
          <DemoBadge id={profile.id} />
          {facts.availability ? <AvailabilityBadge status={facts.availability} /> : null}
          {flags.slice(0, 2).map((v) => (
            <VerificationBadge key={v.kind} flag={v} compact />
          ))}
        </div>
      </div>
      <DirectoryTrailing showChevron={connectionState === "connect"}>
        <ConnectionButton
          profileId={profile.id}
          initialState={connectionState}
          size="sm"
          className="h-9 shrink-0 sm:h-8"
        />
      </DirectoryTrailing>
    </article>
  );
}

export function CompanyCard({ org }: { org: Organisation; following?: boolean }) {
  const href = brandPublicHref(org.passportKind ?? "other", org.slug);
  return (
    <article className={DIRECTORY_ROW_LINKED}>
      <InitialsAvatar
        initials={initialsFromName(org.name)}
        hue={250}
        size={52}
        className="rounded-xl"
        src={org.logoPath}
      />
      <div className="min-w-0 flex-1">
        <p className="type-micro truncate text-brand">{organisationTypeLabel(org.type)}</p>
        <Link href={href} className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH, "mt-0.5")}>
          {org.name}
        </Link>
        <DirectoryMeta items={[org.industry, org.city]} />
        {org.tagline ? <p className="mt-0.5 line-clamp-1 text-sm text-text-secondary">{org.tagline}</p> : null}
        <div className={cn("mt-1.5 empty:hidden", DIRECTORY_ABOVE)}>
          <DemoBadge id={org.id} />
        </div>
      </div>
      <DirectoryTrailing />
    </article>
  );
}

/** Editorial careers listing row — divider-led. */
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
  const facts = [job.city, employmentLabel(job.employmentType), job.experienceLabel, job.salaryLabel].filter(
    (item): item is string => Boolean(item),
  );
  const org = organisationName ?? "Organisation";
  const mark = org
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <Link
      href={`${hrefBase}/${job.id}`}
      className="group grid gap-3 rounded-2xl border border-border bg-white p-4 shadow-[var(--shadow-card)] transition-[border-color,box-shadow] hover:border-brand/25 hover:shadow-[var(--shadow-md)] sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-start sm:gap-4 sm:p-5"
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-sm font-semibold text-brand">
        {mark || "OR"}
      </span>
      <div className="min-w-0">
        <p className="type-micro truncate text-brand">{org}</p>
        <p className="mt-1 break-words text-base font-semibold tracking-tight text-foreground transition-colors group-hover:text-brand sm:text-lg">
          {job.title}
        </p>
        {facts.length > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {facts.map((fact, index) => (
              <li key={`${index}-${fact}`} className="rounded-full border border-border bg-surface-muted px-2 py-0.5 text-xs text-text-secondary">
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
        <p className="type-meta">Posted {formatDistanceToNow(new Date(job.createdAt), { addSuffix: true })}</p>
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
  return (
    <article className={DIRECTORY_ROW_LINKED}>
      <div className="min-w-0 flex-1">
        <p className="type-micro truncate text-brand">{organisationName ?? "Organisation"}</p>
        <Link href={`${hrefBase}/${job.id}`} className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH, "mt-0.5")}>
          {job.title}
        </Link>
        <ul className={cn("mt-2 flex flex-wrap gap-1.5", DIRECTORY_ABOVE)}>
          {[job.city, employmentLabel(job.employmentType), job.experienceLabel, job.salaryLabel]
            .filter((item): item is string => Boolean(item))
            .map((fact, index) => (
              <li key={`${index}-${fact}`} className="rounded-full border border-border bg-white px-2 py-0.5 text-xs text-text-secondary">
                {fact}
              </li>
            ))}
        </ul>
        {job.skills.length > 0 ? (
          <p className={cn("mt-1.5 line-clamp-1 text-xs text-text-secondary", DIRECTORY_ABOVE)}>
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
        <p className="type-meta mt-1">Posted {formatDistanceToNow(new Date(job.createdAt), { addSuffix: true })}</p>
      </div>
      <DirectoryTrailing>
        <DemoBadge id={job.id} />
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
  const where = [gig.siteName, gig.distanceKm != null ? `${gig.distanceKm} km` : null].filter(Boolean).join(" · ");
  const facts = [
    gig.trade,
    gig.shiftLabel,
    gig.seats != null ? `${gig.seats} ${gig.seats === 1 ? "seat" : "seats"}` : null,
    gig.duration ? humanize(gig.duration) : null,
    gig.startLabel,
    where,
  ].filter((item): item is string => Boolean(item));
  return (
    <article className={DIRECTORY_ROW_LINKED}>
      <div className="min-w-0 flex-1">
        <p className="type-micro truncate text-brand">{organisationName ?? "Organisation"}</p>
        <Link href={`/gigs/${gig.id}`} className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH, "mt-0.5 whitespace-normal")}>
          {gig.title}
        </Link>
        {facts.length > 0 ? (
          <ul className={cn("mt-2 flex flex-wrap gap-1.5", DIRECTORY_ABOVE)}>
            {facts.map((fact, index) => (
              <li key={`${index}-${fact}`} className="rounded-full border border-border bg-white px-2 py-0.5 text-xs text-text-secondary">
                {fact}
              </li>
            ))}
          </ul>
        ) : null}
        {gig.payLabel ? <p className={cn("mt-2 text-sm font-semibold text-foreground", DIRECTORY_ABOVE)}>{gig.payLabel}</p> : null}
        {sharedSkills.length > 0 ? (
          <p className="mt-1 text-xs text-text-secondary">
            Names a skill from your passport: {sharedSkills.join(", ")}
          </p>
        ) : null}
      </div>
      <DirectoryTrailing>
        <DemoBadge id={gig.id} />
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
      <div className="min-w-0 flex-1">
        <Link href={`/projects/${project.slug}`} className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH)}>
          {project.name}
        </Link>
        {roleTitle ? <p className="mt-0.5 line-clamp-1 text-sm text-text-secondary">{roleTitle}</p> : null}
        <DirectoryMeta items={[place, project.type]} />
        <div className={cn("mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden", DIRECTORY_ABOVE)}>
          <DemoBadge id={project.id} />
          <Badge variant="muted" className="capitalize">
            {project.status.replace("_", " ")}
          </Badge>
          {project.verified ? <Badge variant="verify">Verified</Badge> : null}
        </div>
      </div>
      <DirectoryTrailing />
    </article>
  );
}

export function ServiceCard({ service }: { service: OrgService }) {
  const href = service.organisationSlug
    ? brandPublicHref(service.passportKind ?? "other", service.organisationSlug)
    : null;
  return (
    <article className={href ? DIRECTORY_ROW_LINKED : DIRECTORY_ROW}>
      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-brand">
        <Building2 className="size-5" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        {service.organisationName ? <p className="type-micro truncate text-brand">{service.organisationName}</p> : null}
        {href ? (
          <Link href={href} className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH, "mt-0.5")}>
            {service.name}
          </Link>
        ) : (
          <p className={cn(DIRECTORY_TITLE, "mt-0.5")}>{service.name}</p>
        )}
        {service.description ? (
          <p className="mt-0.5 line-clamp-1 text-sm text-text-secondary">{service.description}</p>
        ) : null}
        <DirectoryMeta
          items={[
            service.pricingModel,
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
          <p className="mt-0.5 line-clamp-1 text-sm text-text-secondary">{profile.headline}</p>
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
}: {
  completeness: number;
  components: PassportComponent[];
  hrefFor?: (id: string) => string;
}) {
  const verifiedCount = components.filter((c) => c.status === "verified").length;
  return (
    <div className="rounded-lg border border-border bg-white p-3.5 sm:p-4">
      <p className="type-micro text-brand">Passport evidence</p>
      <h2 className="mt-1 type-section">Professional passport</h2>
      <p className="mt-1.5 text-sm leading-6 text-text-secondary sm:mt-2">
        Labelled professional information where a check has completed — not a hidden score.
      </p>
      <p className="mt-1 text-sm text-text-secondary sm:mt-1.5">
        {verifiedCount} verified · {completeness}% of sections present.
      </p>
      <ul className="mt-2.5 grid gap-1.5 sm:mt-3 sm:grid-cols-2 sm:gap-2">
        {components.map((c) => (
          <li key={c.id}>
            <Link
              href={hrefFor?.(c.id) ?? PASSPORT_HREF[c.id] ?? "/passport"}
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
          <span className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full bg-brand" aria-hidden />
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
