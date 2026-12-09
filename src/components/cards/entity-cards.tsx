import Link from "next/link";
import type { ReactNode } from "react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Banknote, Building2, ChevronRight, Clock, MapPin } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { AvailabilityBadge, VerificationBadge } from "@/components/identity/verification";
import { InitialsAvatar } from "@/components/identity/visuals";
import { ConnectionButton } from "@/components/identity/network-buttons";
import { Badge } from "@/components/ui/badge";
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
import { PhotoFrame } from "@/components/identity/media-photo";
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
/* Shared card chrome                                                        */
/* Every entity card uses the same radius (8px via surface-card), border,     */
/* 16px padding, title/meta typography and hover/focus affordance.           */
/* ------------------------------------------------------------------------ */

/** Static card shell. */
export const CARD_SHELL = "surface-card group relative flex h-full min-w-0 flex-col overflow-hidden";
/** Card shell for cards whose title link covers the whole card. */
export const CARD_SHELL_LINKED = cn(CARD_SHELL, "lift focus-within:border-border-strong");
/** Title typography shared by every card. */
export const CARD_TITLE =
  "type-card block min-w-0 break-words text-foreground transition-colors duration-200 group-hover:text-brand";
/**
 * Stretches the title link over the whole card (positioned on the nearest
 * `relative` ancestor), so the card is one large click target without nesting
 * buttons or other links inside an anchor. The focus ring is drawn on the
 * stretched area so keyboard users see the whole card highlighted.
 */
export const STRETCHED_LINK =
  "after:absolute after:inset-0 after:z-0 after:rounded-lg focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring";
/** Lifts an element above the stretched link so it keeps its own pointer events. */
export const ABOVE_LINK = "relative z-10";

/**
 * Card-safe public facts for a person. Directory and list queries return
 * profiles without applying per-field visibility, so cards only show location,
 * availability and preferred roles when the member made them public. A masked
 * or "not looking" availability is omitted rather than shown as a status.
 */
export function publicCardFacts(profile: PublicProfile) {
  const viewer = publicViewer();
  const locationPublic = audienceAllows(profile.locationVisibleTo, viewer);
  const availabilityPublic = audienceAllows(profile.availabilityVisibleTo, viewer);
  return {
    city: locationPublic ? profile.city : null,
    availability:
      availabilityPublic && profile.availabilityStatus !== "not_looking" ? profile.availabilityStatus : null,
    trade: profile.classification ?? (availabilityPublic ? profile.preferredRoles[0] ?? null : null),
  };
}

/** One quiet line of metadata. Empty items are dropped; nothing renders when all are empty. */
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

const metaIcon = "size-3.5 shrink-0 text-muted-foreground/80";

function humanize(value: string) {
  return value.replaceAll("_", " ");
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
    <article className={CARD_SHELL_LINKED}>
      <div className="flex min-w-0 flex-1 gap-3 p-4">
        <InitialsAvatar
          initials={initialsFromName(profile.fullName)}
          hue={hueFromId(profile.id)}
          size={52}
          src={profile.avatarPath}
        />
        <div className="min-w-0 flex-1">
          <Link href={href} className={cn(CARD_TITLE, STRETCHED_LINK, "truncate")}>
            {profile.fullName}
          </Link>
          <p className="mt-0.5 line-clamp-2 text-sm leading-5 text-text-secondary">{profile.headline ?? "Professional"}</p>
          <CardMeta
            className="mt-2"
            items={[
              facts.city ? { key: "city", icon: <MapPin className={metaIcon} aria-hidden />, label: facts.city } : null,
              facts.trade ? { key: "trade", label: facts.trade } : null,
            ]}
          />
          <div className={cn("mt-2.5 flex flex-wrap items-center gap-1.5 empty:hidden", ABOVE_LINK)}>
            <DemoBadge id={profile.id} />
            {facts.availability ? <AvailabilityBadge status={facts.availability} /> : null}
            {flags.slice(0, 2).map((v) => (
              <VerificationBadge key={v.kind} flag={v} compact />
            ))}
          </div>
        </div>
      </div>
      <div className={cn("px-4 pb-4 empty:hidden", ABOVE_LINK)}>
        <ConnectionButton
          profileId={profile.id}
          initialState={connectionState}
          size="sm"
          className="h-11 w-full sm:h-8 sm:w-auto"
        />
      </div>
    </article>
  );
}

export function CompanyCard({ org }: { org: Organisation; following?: boolean }) {
  const href = brandPublicHref(org.passportKind ?? "other", org.slug);
  return (
    <article className={CARD_SHELL_LINKED}>
      <PhotoFrame src={org.coverPath} alt="" className="aspect-[3/1] w-full" />
      <div className="flex min-w-0 flex-1 flex-col px-4 pb-4">
        <InitialsAvatar
          initials={initialsFromName(org.name)}
          hue={250}
          size={48}
          className="-mt-6 rounded-md"
          src={org.logoPath}
        />
        <div className="mt-2.5 min-w-0">
          <Link href={href} className={cn(CARD_TITLE, STRETCHED_LINK, "truncate")}>
            {org.name}
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <DemoBadge id={org.id} />
            <span className="type-meta">{organisationTypeLabel(org.type)}</span>
          </div>
          {org.tagline ? <p className="mt-2 line-clamp-2 text-sm leading-5 text-text-secondary">{org.tagline}</p> : null}
          <CardMeta
            className="mt-2"
            items={[
              org.industry ? { key: "industry", label: org.industry } : null,
              org.city ? { key: "city", icon: <MapPin className={metaIcon} aria-hidden />, label: org.city } : null,
            ]}
          />
        </div>
      </div>
    </article>
  );
}

/** Editorial careers listing row — divider-led, not a card shell. */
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
  const meta = [
    job.city,
    humanize(job.employmentType),
    job.experienceLabel,
    job.salaryLabel,
  ].filter(Boolean);
  return (
    <Link
      href={`${hrefBase}/${job.id}`}
      className="group grid gap-3 border-b border-border py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-6 sm:py-6"
    >
      <div className="min-w-0">
        <p className="type-micro truncate text-brand">{organisationName ?? "Organisation"}</p>
        <p className="mt-1.5 break-words text-lg font-semibold tracking-tight text-foreground transition-colors group-hover:text-brand sm:text-xl">
          {job.title}
        </p>
        {meta.length > 0 ? (
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{meta.join(" · ")}</p>
        ) : null}
        {job.skills.length > 0 ? (
          <p className="mt-2 line-clamp-1 text-sm text-text-secondary">
            Skills: {job.skills.slice(0, 5).join(", ")}
            {job.skills.length > 5 ? ` +${job.skills.length - 5}` : ""}
          </p>
        ) : null}
        {sharedSkills.length > 0 ? (
          <p className="mt-2 text-xs leading-5 text-text-secondary">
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
        <p className="type-meta">
          Posted {formatDistanceToNow(new Date(job.createdAt), { addSuffix: true })}
        </p>
        <span className="inline-flex items-center gap-1 text-sm font-medium text-brand opacity-0 transition-opacity group-hover:opacity-100 sm:opacity-100">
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
  /** Skill labels on this role that overlap the signed-in passport. Empty when signed out. */
  sharedSkills?: string[];
}>) {
  return (
    <article className={CARD_SHELL_LINKED}>
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="type-micro min-w-0 truncate">{organisationName ?? "Organisation"}</p>
          <span className="flex shrink-0 items-center gap-1.5">
            <DemoBadge id={job.id} />
            <Badge variant={job.closedAt ? "muted" : "success"}>{job.closedAt ? "Closed" : "Open"}</Badge>
          </span>
        </div>
        <Link href={`${hrefBase}/${job.id}`} className={cn(CARD_TITLE, STRETCHED_LINK, "mt-1.5 text-base")}>
          {job.title}
        </Link>
        <CardMeta
          className="mt-2"
          items={[
            job.city ? { key: "city", icon: <MapPin className={metaIcon} aria-hidden />, label: job.city } : null,
            { key: "type", label: <span className="capitalize">{humanize(job.employmentType)}</span> },
            job.experienceLabel ? { key: "exp", label: job.experienceLabel } : null,
            job.salaryLabel ? { key: "salary", icon: <Banknote className={metaIcon} aria-hidden />, label: job.salaryLabel } : null,
          ]}
        />
        {job.skills.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {job.skills.slice(0, 4).map((skill) => (
              <Badge key={skill} variant={sharedSkills.includes(skill) ? "primary" : "outline"}>
                {skill}
              </Badge>
            ))}
          </div>
        ) : null}
        {sharedSkills.length > 0 ? (
          <p className="mt-2 text-xs leading-5 text-text-secondary">
            Names skills from your passport: {sharedSkills.slice(0, 3).join(", ")}
            {sharedSkills.length > 3 ? ` +${sharedSkills.length - 3}` : ""}
          </p>
        ) : null}
        <p className="type-meta mt-auto pt-3">
          Posted {formatDistanceToNow(new Date(job.createdAt), { addSuffix: true })}
        </p>
      </div>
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
  /** Trade labels that overlap the signed-in passport. Empty when signed out. */
  sharedSkills?: string[];
}) {
  const chips = [
    gig.trade,
    gig.shiftLabel,
    gig.seats != null ? `${gig.seats} ${gig.seats === 1 ? "seat" : "seats"}` : null,
  ].filter(Boolean) as string[];
  const when = [gig.startLabel, gig.duration].filter(Boolean).join(" · ");
  const where = [gig.siteName, gig.distanceKm != null ? `${gig.distanceKm} km` : null].filter(Boolean).join(" · ");
  return (
    <article className={CARD_SHELL_LINKED}>
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="type-micro text-brand">Gig</p>
          <span className="flex shrink-0 items-center gap-1.5">
            <DemoBadge id={gig.id} />
            <Badge variant={gig.closedAt ? "muted" : gig.seats === 0 ? "warning" : "success"}>
              {gig.closedAt ? "Closed" : gig.seats === 0 ? "Full" : "Open"}
            </Badge>
          </span>
        </div>
        <Link href={`/gigs/${gig.id}`} className={cn(CARD_TITLE, STRETCHED_LINK, "mt-1.5 text-base")}>
          {gig.title}
        </Link>
        {gig.payLabel ? <p className="mt-1 text-sm font-semibold text-foreground">{gig.payLabel}</p> : null}
        {chips.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {chips.map((chip) => (
              <Badge key={chip} variant={sharedSkills.includes(chip) ? "primary" : "outline"}>
                {chip}
              </Badge>
            ))}
          </div>
        ) : null}
        {sharedSkills.length > 0 ? (
          <p className="mt-2 text-xs leading-5 text-text-secondary">
            Names a skill from your passport: {sharedSkills.join(", ")}
          </p>
        ) : null}
        <CardMeta
          className="mt-auto flex-col items-start pt-3"
          items={[
            when ? { key: "when", icon: <Clock className={metaIcon} aria-hidden />, label: when } : null,
            where ? { key: "where", icon: <MapPin className={metaIcon} aria-hidden />, label: where } : null,
            organisationName
              ? { key: "org", icon: <Building2 className={metaIcon} aria-hidden />, label: organisationName }
              : null,
          ]}
        />
      </div>
    </article>
  );
}

export function ProjectCard({ project, roleTitle }: { project: NetworkProject; roleTitle?: string }) {
  const place = [project.locality, project.city].filter(Boolean).join(", ");
  return (
    <article className={CARD_SHELL_LINKED}>
      <PhotoFrame src={project.coverImageUrl} alt="" className="aspect-[16/10] w-full" />
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <Link href={`/projects/${project.slug}`} className={cn(CARD_TITLE, STRETCHED_LINK)}>
          {project.name}
        </Link>
        {roleTitle ? <p className="mt-1 text-sm text-text-secondary">{roleTitle}</p> : null}
        <CardMeta
          className="mt-1.5"
          items={[place ? { key: "place", icon: <MapPin className={metaIcon} aria-hidden />, label: place } : null]}
        />
        <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
          <DemoBadge id={project.id} />
          <Badge variant="muted" className="capitalize">
            {project.status.replace("_", " ")}
          </Badge>
          {project.verified ? <Badge variant="verify">Verified project</Badge> : null}
          {project.type ? <Badge variant="outline">{project.type}</Badge> : null}
        </div>
      </div>
    </article>
  );
}

export function ServiceCard({ service }: { service: OrgService }) {
  const href = service.organisationSlug
    ? brandPublicHref(service.passportKind ?? "other", service.organisationSlug)
    : null;
  return (
    <article className={href ? CARD_SHELL_LINKED : CARD_SHELL}>
      <div className="flex min-w-0 flex-1 flex-col p-4">
        {href ? (
          <Link href={href} className={cn(CARD_TITLE, STRETCHED_LINK)}>
            {service.name}
          </Link>
        ) : (
          <p className={CARD_TITLE}>{service.name}</p>
        )}
        {service.description ? (
          <p className="mt-1 line-clamp-3 text-sm leading-5 text-text-secondary">{service.description}</p>
        ) : null}
        {service.pricingModel ? <p className="mt-2 text-xs font-medium text-foreground">{service.pricingModel}</p> : null}
        <CardMeta
          className="mt-auto pt-3"
          items={[
            service.locations.length > 0
              ? {
                  key: "coverage",
                  icon: <MapPin className={metaIcon} aria-hidden />,
                  label: `Coverage: ${service.locations.join(" · ")}`,
                }
              : null,
            service.organisationName
              ? { key: "org", icon: <Building2 className={metaIcon} aria-hidden />, label: service.organisationName }
              : null,
          ]}
        />
      </div>
    </article>
  );
}

export function ProfileMiniCard({ profile }: { profile: PublicProfile }) {
  const facts = publicCardFacts(profile);
  return (
    <article className={CARD_SHELL_LINKED}>
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <InitialsAvatar initials={initialsFromName(profile.fullName)} hue={hueFromId(profile.id)} size={48} src={profile.avatarPath} />
        <Link
          href={personPublicHref(profile.handle, profile.occupationMode)}
          className={cn(CARD_TITLE, STRETCHED_LINK, "mt-2.5")}
        >
          {profile.fullName}
        </Link>
        {profile.headline ? (
          <p className="mt-0.5 line-clamp-2 text-sm leading-5 text-text-secondary">{profile.headline}</p>
        ) : null}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 empty:hidden">
          <DemoBadge id={profile.id} />
          {facts.availability ? <AvailabilityBadge status={facts.availability} /> : null}
        </div>
      </div>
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
    <div className="surface-card p-4 sm:p-5">
      <p className="type-micro text-brand">Passport evidence</p>
      <h2 className="mt-1 type-section">Professional passport</h2>
      <p className="mt-2 text-sm leading-6 text-text-secondary">
        This profile is backed by labelled professional information where a check has completed. Not a hidden score.
      </p>
      <p className="mt-2 text-sm text-text-secondary">
        {verifiedCount} verified · {completeness}% of sections present.
      </p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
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
    <ol className="relative space-y-5 border-l border-border pl-5">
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
