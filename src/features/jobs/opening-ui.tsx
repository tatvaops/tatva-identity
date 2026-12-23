import Link from "next/link";
import type { ReactNode } from "react";
import { CircleCheck, ChevronRight } from "lucide-react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Badge } from "@/components/ui/badge";
import { isDemoRecordId } from "@/lib/domain/demo";
import { OrgMonogram } from "@/components/identity/visuals";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";
import { meaningfulSummary } from "@/features/identiti/directory-shared";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { gigFacts, jobFacts, leadingFacts, placeBesideName, seatsLeftText } from "@/lib/domain/opening-facts";
import { employmentTypeLabel } from "@/lib/domain/opening-filters";
import { postedAgo } from "@/lib/domain/posted-ago";
import { cn } from "@/lib/utils";
import type { GigPost, JobPost, Organisation } from "@/lib/types/identity";

/** The organisation fields a listing row needs. A full Organisation also fits. */
export type OpeningOrg = Pick<Organisation, "id" | "name" | "logoPath">;

/** Shared surface for every card on the jobs and gigs pages: the one card surface (12px radius, card shadow token). */
export const OPENING_CARD = "surface-card";

/** Subtle grid used where an organisation has no cover photo. Never carries text. */
export const OPENING_PATTERN =
  "bg-[color-mix(in_srgb,var(--brand)_5%,white)] bg-[linear-gradient(to_right,color-mix(in_srgb,var(--brand)_9%,transparent)_1px,transparent_1px),linear-gradient(to_bottom,color-mix(in_srgb,var(--brand)_9%,transparent)_1px,transparent_1px)] bg-[size:24px_24px]";

/** Quiet chip for a single fact, on the one chip shape (Badge). */
export function FactChip({
  children,
  tone = "neutral",
  className,
}: Readonly<{ children: ReactNode; tone?: "neutral" | "brand" | "warning"; className?: string }>) {
  return (
    <Badge variant={tone} className={cn("shrink-0 align-middle", className)}>
      {children}
    </Badge>
  );
}

/**
 * Masthead of the jobs, careers and gigs boards: a thin wrapper over the one
 * DirectoryMasthead. `count` opens the lead with the board's live size; `tabs`
 * holds the Roles | Gigs switch.
 */
export function OpeningsMasthead({
  eyebrow,
  title,
  description,
  children,
  count,
  tabs,
}: Readonly<{
  eyebrow: string;
  title: string;
  description: ReactNode;
  children?: ReactNode;
  /** Live count that opens the lead ("12 open roles."), from live rows only. */
  count?: ReactNode;
  /** Tabs under the head, for example the Roles | Gigs switch. */
  tabs?: ReactNode;
}>) {
  return (
    <DirectoryMasthead micro={eyebrow} title={title} body={description} count={count} tabs={tabs} actionTone="quiet">
      {children}
    </DirectoryMasthead>
  );
}

const ROW =
  "group relative flex items-start gap-3 px-3.5 py-3 sm:py-3.5 transition-colors duration-150 ease-out hover:bg-[color-mix(in_srgb,var(--foreground)_2.5%,white)] motion-reduce:transition-none sm:gap-3.5 sm:px-4";
const ROW_TITLE =
  "line-clamp-2 min-w-0 break-words text-[15px] font-semibold leading-snug tracking-[-0.01em] text-foreground outline-none after:absolute after:inset-0 after:content-[''] group-hover:text-brand focus-visible:after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring";

function MetaLine({
  items,
  className,
  keepWhole = false,
}: Readonly<{ items: (string | null | undefined)[]; className?: string; keepWhole?: boolean }>) {
  const visible = items.filter((item): item is string => Boolean(item && item.trim()));
  if (visible.length === 0) return null;
  if (keepWhole) {
    // Each fact moves to the next line as a unit ("50-200" never splits at its hyphen); a fact
    // longer than the line still wraps inside itself. Every fact carries a leading separator in
    // a fixed 16px slot and the row is pulled 16px left under a clip, so a separator that would
    // open a line is hidden instead of dangling.
    return (
      <p className={cn("overflow-hidden text-[13px] leading-5 text-muted-foreground", className)}>
        <span className="-ml-4 flex flex-wrap">
          {visible.map((item, index) => (
            <span key={`${index}-${item}`} className="flex min-w-0 max-w-full">
              <span aria-hidden className="w-4 shrink-0 text-center opacity-60">
                ·
              </span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{item}</span>
            </span>
          ))}
        </span>
      </p>
    );
  }
  return (
    <p className={cn("text-[13px] leading-5 text-muted-foreground", className)}>
      {visible.map((item, index) => (
        <span key={`${index}-${item}`}>
          {index > 0 ? (
            <span aria-hidden className="mx-1.5 opacity-60">
              ·
            </span>
          ) : null}
          <span className="[overflow-wrap:anywhere]">{item}</span>
        </span>
      ))}
    </p>
  );
}

/**
 * One fact on a row's fact line. `only` limits it to phones ("phone") or to
 * wider screens ("wide"); `tone` colours a status such as seats left.
 */
export type RowFact = Readonly<{ text: string; tone?: "brand" | "warning"; only?: "phone" | "wide" }>;

/**
 * The fact line of a job row: city, employment type and experience, with the
 * first skills from sm up. Seed filler ("Demonstration band") is never a fact,
 * and a city already at the end of the organisation's name is not repeated.
 */
export function jobRowFacts(
  job: Pick<JobPost, "city" | "employmentType" | "experienceLabel" | "salaryLabel" | "skills">,
  organisationName: string | null | undefined,
): RowFact[] {
  const facts = jobFacts(job);
  const lead = leadingFacts([placeBesideName(organisationName, facts.city), employmentTypeLabel(job.employmentType), facts.experience], 3);
  const out = lead.map((text): RowFact => ({ text }));
  const skills = job.skills.map((skill) => skill.trim()).filter(Boolean);
  if (skills.length > 0) {
    const more = skills.length > 3 ? ` +${skills.length - 3}` : "";
    out.push({ text: skills.slice(0, 3).join(", ") + more, only: "wide" });
  }
  return out;
}

/**
 * The fact line of a gig row: site, trade and shift on phones (with seats
 * left), plus start and duration from sm up, where seats sit in the right
 * column. The distance is left out: the poster types it with no reference
 * point, so on a list it would read as distance from the reader.
 */
export function gigRowFacts(
  gig: Pick<GigPost, "siteName" | "trade" | "shiftLabel" | "payLabel" | "startLabel" | "duration" | "distanceKm" | "seats">,
  organisationName: string | null | undefined,
): RowFact[] {
  const facts = gigFacts(gig);
  const lead = leadingFacts([placeBesideName(organisationName, facts.site), facts.trade, facts.shift, facts.start, facts.duration], 5);
  const out = lead.map((text, index): RowFact => (index >= 3 ? { text, only: "wide" } : { text }));
  if (facts.seats) out.push({ text: facts.seats, tone: facts.full ? "warning" : "brand", only: "phone" });
  return out;
}

/** Facts in one line, separated by dots; each fact wraps as a unit and no line opens on a separator. */
function FactLine({ facts, className }: Readonly<{ facts: readonly RowFact[]; className?: string }>) {
  const visible = facts.filter((fact) => fact.text.trim());
  if (visible.length === 0) return null;
  return (
    <p className={cn("overflow-hidden text-[13px] leading-5 text-muted-foreground", className)}>
      <span className="-ml-4 flex flex-wrap">
        {visible.map((fact, index) => (
          <span
            key={`${index}-${fact.text}`}
            className={cn("flex min-w-0 max-w-full", fact.only === "wide" && "max-sm:hidden", fact.only === "phone" && "sm:hidden")}
          >
            <span aria-hidden className="w-4 shrink-0 text-center opacity-60">
              ·
            </span>
            {index > 0 ? <span className="sr-only">, </span> : null}
            <span
              className={cn(
                "min-w-0 [overflow-wrap:anywhere]",
                fact.tone === "brand" && "font-medium text-brand",
                fact.tone === "warning" && "font-medium text-warning",
              )}
            >
              {fact.text}
            </span>
          </span>
        ))}
      </span>
    </p>
  );
}

function SharedSkills({ labels, lead }: Readonly<{ labels: string[]; lead: string }>) {
  if (labels.length === 0) return null;
  return (
    <p className="mt-1.5 text-xs leading-5 text-text-secondary">
      {lead}: {labels.slice(0, 3).join(", ")}
      {labels.length > 3 ? ` +${labels.length - 3}` : ""}
    </p>
  );
}

/**
 * Why a row is shown, in the member's own words ("Carpentry · Pune"), as a
 * brand line with a check. Replaces the shared-skills line when set. `status`
 * ("Closed") is said first, in the warning tone.
 */
function RowReason({ text, lead, status }: Readonly<{ text: string; lead: string; status?: string | null }>) {
  return (
    <p className="mt-1.5 flex min-w-0 items-start gap-1.5 text-xs font-medium leading-5 text-brand">
      <CircleCheck aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        <span className="sr-only">{lead} </span>
        {status ? <span className="text-warning">{status} · </span> : null}
        {text}
      </span>
    </p>
  );
}

/** White card that holds dense opening rows separated by hairlines. */
export function OpeningList({ children, className }: Readonly<{ children: ReactNode; className?: string }>) {
  return <ul className={cn(OPENING_CARD, "divide-y divide-border overflow-hidden", className)}>{children}</ul>;
}

/**
 * Title of a row. The whole row is one link, stretched from here. On phones the
 * title clamps to two lines and the Demo label moves down to the last line.
 */
function RowTitle({ href, id, children }: Readonly<{ href: string; id: string; children: ReactNode }>) {
  return (
    <div className="flex items-start gap-x-2 gap-y-1 sm:flex-wrap sm:items-center">
      <Link href={href} className={ROW_TITLE}>
        {children}
      </Link>
      <DemoBadge id={id} className="hidden sm:inline-flex" />
    </div>
  );
}

/** Who posts the opening, under the title. The logo or monogram sits at the start of the row. */
function RowOrganisation({ name }: Readonly<{ name: string | null }>) {
  if (!name?.trim()) return null;
  return <p className="mt-0.5 truncate text-[13px] font-medium leading-5 text-text-secondary">{name}</p>;
}

/**
 * Demo label, pay and posted date. Phones only; wider screens show the label beside the title and
 * the rest in the right column. The label sits here because this line has room to spare, so the
 * organisation line and the facts above stay whole. Pay is never cut: when the three do not fit on
 * one line, "Posted …" moves to the next, and a pay longer than the line wraps.
 */
function PhoneFootLine({ id, pay, posted }: Readonly<{ id: string; pay: string | null; posted: string | null }>) {
  if (!pay && !posted && !isDemoRecordId(id)) return null;
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] leading-5 sm:hidden">
      <DemoBadge id={id} />
      {pay ? <span className="min-w-0 font-semibold tabular-nums text-foreground [overflow-wrap:anywhere]">{pay}</span> : null}
      {posted ? <span className="whitespace-nowrap text-muted-foreground">Posted {posted.toLowerCase()}</span> : null}
    </p>
  );
}

function RowChevron() {
  return (
    <ChevronRight
      aria-hidden
      className="mt-3 size-4 shrink-0 text-border-strong transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-brand motion-reduce:transition-none"
    />
  );
}

/** Pay as the row's right-aligned figure, then seats and the posted date. From sm up. */
function RowAside({ pay, seats, full, posted }: Readonly<{ pay: string | null; seats?: string | null; full?: boolean; posted: string | null }>) {
  if (!pay && !seats && !posted) return null;
  return (
    <div className="hidden w-44 shrink-0 flex-col items-end gap-0.5 text-right sm:flex">
      {pay ? <span className="max-w-full break-words text-[15px] font-semibold leading-snug tabular-nums text-foreground">{pay}</span> : null}
      {seats ? (
        <span className={cn("text-[13px] font-medium leading-5 tabular-nums", full ? "text-warning" : "text-brand")}>{seats}</span>
      ) : null}
      {posted ? <span className="text-[13px] leading-5 text-muted-foreground">Posted {posted.toLowerCase()}</span> : null}
    </div>
  );
}

export function JobRow({
  job,
  organisation,
  organisationName,
  hrefBase = "/jobs",
  sharedSkills = [],
  now,
  reason,
  reasonLead = "Why this is for you:",
  status,
}: Readonly<{
  job: JobPost;
  organisation?: OpeningOrg | null;
  organisationName?: string;
  hrefBase?: "/jobs" | "/careers";
  sharedSkills?: string[];
  /** Clock for "Posted ... ago". Pass the server's when the row renders inside a client component. */
  now?: number;
  /** Why this row is shown, in the member's own words. Replaces the shared-skills line. */
  reason?: string;
  /** What a screen reader hears before the reason. */
  reasonLead?: string;
  /** A state said before the reason, such as "Closed". */
  status?: string | null;
}>) {
  const orgName = organisation?.name ?? organisationName ?? null;
  const posted = postedAgo(job.createdAt, now);
  const facts = jobFacts(job);
  return (
    <li className={ROW}>
      <OrgMonogram name={orgName} src={organisation?.logoPath} />
      <div className="min-w-0 flex-1">
        <RowTitle href={`${hrefBase}/${job.id}`} id={job.id}>
          {job.title}
        </RowTitle>
        <RowOrganisation name={orgName} />
        <FactLine facts={jobRowFacts(job, orgName)} className="mt-0.5" />
        {reason ? (
          <RowReason text={reason} lead={reasonLead} status={status} />
        ) : (
          <SharedSkills labels={sharedSkills} lead="Overlaps your passport" />
        )}
        <PhoneFootLine id={job.id} pay={facts.pay} posted={posted} />
      </div>
      <RowAside pay={facts.pay} posted={posted} />
      <RowChevron />
    </li>
  );
}

/** "3 seats left", "1 seat left" or "All seats filled". Null when the gig names no seat count. */
export const seatsLeftLabel = seatsLeftText;

export function GigRow({
  gig,
  organisation,
  organisationName,
  sharedSkills = [],
  now,
  reason,
  reasonLead = "Why this is for you:",
  status,
}: Readonly<{
  gig: GigPost;
  organisation?: OpeningOrg | null;
  organisationName?: string;
  sharedSkills?: string[];
  /** Clock for "Posted ... ago". Pass the server's when the row renders inside a client component. */
  now?: number;
  /** Why this row is shown, in the member's own words. Replaces the shared-skills line. */
  reason?: string;
  /** What a screen reader hears before the reason. */
  reasonLead?: string;
  /** A state said before the reason, such as "Closed". */
  status?: string | null;
}>) {
  const orgName = organisation?.name ?? organisationName ?? null;
  const posted = postedAgo(gig.createdAt, now);
  const facts = gigFacts(gig);
  return (
    <li className={ROW}>
      <OrgMonogram name={orgName} src={organisation?.logoPath} />
      <div className="min-w-0 flex-1">
        <RowTitle href={`/gigs/${gig.id}`} id={gig.id}>
          {gig.title}
        </RowTitle>
        <RowOrganisation name={orgName} />
        <FactLine facts={gigRowFacts(gig, orgName)} className="mt-0.5" />
        {reason ? (
          <RowReason text={reason} lead={reasonLead} status={status} />
        ) : (
          <SharedSkills labels={sharedSkills} lead="Names a skill from your passport" />
        )}
        <PhoneFootLine id={gig.id} pay={facts.pay} posted={posted} />
      </div>
      <RowAside pay={facts.pay} seats={facts.seats} full={facts.full} posted={posted} />
      <RowChevron />
    </li>
  );
}

/** Who posted the opening: logo, name, what the record says about them, link to their passport. */
export function PostedByCard({ organisation, className }: Readonly<{ organisation: Organisation; className?: string }>) {
  const href = brandPublicHref(organisation.passportKind ?? "other", organisation.slug);
  const place = [organisation.locality, organisation.city].filter(Boolean).join(", ");
  const facts = [organisation.industry, place, organisation.teamSizeLabel, organisation.foundedYear ? `Since ${organisation.foundedYear}` : null].filter(
    (item): item is string => Boolean(item),
  );
  // Seed copy ("Fictional ... demonstration network") is not a description of the organisation.
  const summary = meaningfulSummary(organisation.tagline);
  return (
    <section className={cn(OPENING_CARD, "p-4", className)} aria-label="Posted by">
      <h2 className="type-micro text-brand">Posted by</h2>
      <div className="group relative mt-3 flex items-start gap-3">
        <OrgMonogram name={organisation.name} src={organisation.logoPath} size={48} />
        <div className="min-w-0 flex-1">
          <Link
            href={href}
            className="break-words text-[15px] font-semibold leading-snug text-foreground outline-none after:absolute after:inset-0 after:content-[''] group-hover:text-brand focus-visible:after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {organisation.name}
          </Link>
          <MetaLine items={facts} className="mt-0.5" keepWhole />
          <div className="mt-1 empty:hidden">
            <DemoBadge id={organisation.id} />
          </div>
        </div>
        <ChevronRight aria-hidden className="mt-1 size-4 shrink-0 text-border-strong group-hover:text-brand" />
      </div>
      {summary ? <p className="mt-3 line-clamp-3 text-[13px] leading-5 text-text-secondary">{summary}</p> : null}
    </section>
  );
}
