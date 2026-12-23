import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { PhotoFrame } from "@/components/identity/media-photo";
import { Badge } from "@/components/ui/badge";
import { meaningfulSummary } from "@/features/identiti/directory-shared";
import { OrgMark } from "@/features/search/utility-kit";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { organisationTypeLabel } from "@/lib/domain/org-config";
import { gigFacts, jobFacts } from "@/lib/domain/opening-facts";
import { employmentTypeLabel } from "@/lib/domain/posting-ui-readiness";
import { cn } from "@/lib/utils";
import type { GigPost, JobPost, NetworkProject, Organisation } from "@/lib/types/identity";

/**
 * Search result rows. Each sits inside a DirectoryList; the whole row is one
 * link (stretched from the title), and the demonstration label sits under the
 * name so long names keep the full width on a phone.
 */

const ROW =
  "group relative flex min-w-0 items-center gap-3 px-3.5 py-3 transition-colors duration-150 ease-out hover:bg-[color-mix(in_srgb,var(--brand)_3.5%,white)] has-[:focus-visible]:bg-[color-mix(in_srgb,var(--brand)_4%,white)] motion-reduce:transition-none sm:gap-3.5 sm:px-4 sm:py-3.5";

const TITLE = "min-w-0 text-[15px] font-semibold leading-snug tracking-[-0.01em] text-foreground";

const STRETCH =
  "line-clamp-2 rounded-sm after:absolute after:inset-0 group-hover:text-brand focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring";

const META = "mt-0.5 line-clamp-1 text-[13px] leading-5 text-muted-foreground";

/** The organisation behind a job or gig, as /jobs and /gigs show it. Null when it could not be read. */
type HiringOrganisation = Pick<Organisation, "name" | "logoPath"> | null;

/** Who is hiring, under the title. Nothing when the organisation could not be read. */
function HiringLine({ organisation }: Readonly<{ organisation?: HiringOrganisation }>) {
  if (!organisation?.name.trim()) return null;
  return <p className="mt-0.5 truncate text-[13px] font-medium leading-5 text-text-secondary">{organisation.name}</p>;
}

function Chevron() {
  return (
    <ChevronRight
      className="size-4 shrink-0 text-muted-foreground/60 transition-[transform,color] duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-brand motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
      aria-hidden
    />
  );
}

function Labels({ children }: Readonly<{ children: ReactNode }>) {
  return <div className="mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden">{children}</div>;
}

function dotted(items: ReadonlyArray<string | null | undefined | false>) {
  return items.filter((item): item is string => Boolean(item && item.trim())).join(" · ");
}

export function OrgResult({ org }: Readonly<{ org: Organisation }>) {
  const summary = meaningfulSummary(org.tagline);
  const meta = dotted([organisationTypeLabel(org.type), org.industry, org.city]);
  return (
    <article className={ROW}>
      <OrgMark name={org.name} src={org.logoPath} className="self-start" />
      <div className="min-w-0 flex-1">
        <h3 className={TITLE}>
          <Link href={brandPublicHref(org.passportKind ?? "other", org.slug)} className={STRETCH}>
            {org.name}
          </Link>
        </h3>
        {meta ? <p className={META}>{meta}</p> : null}
        {summary ? <p className="mt-0.5 line-clamp-1 text-sm leading-5 text-text-secondary">{summary}</p> : null}
        <Labels>
          <DemoBadge id={org.id} />
        </Labels>
      </div>
      <Chevron />
    </article>
  );
}

/**
 * Project cover at 4:3. Without a cover (or when the file fails to load): the
 * shared light fallback with a small monogram of the project name.
 * Decorative: the project name is the row's link.
 */
function ProjectThumb({ name, src }: Readonly<{ name: string; src: string | null }>) {
  return (
    <span aria-hidden className="block w-[4.5rem] shrink-0 self-start sm:w-24">
      <PhotoFrame
        src={src}
        alt=""
        fallbackLabel={name}
        className="aspect-[4/3] w-full rounded-lg border border-border"
      />
    </span>
  );
}

const PROJECT_STATUS: Record<NetworkProject["status"], string> = {
  completed: "Completed",
  in_progress: "In progress",
  handover: "Handover",
};

export function ProjectResult({ project }: Readonly<{ project: NetworkProject }>) {
  const place = [project.locality, project.city].filter(Boolean).join(", ");
  const meta = dotted([place, project.type, project.valueLabel]);
  return (
    <article className={ROW}>
      <ProjectThumb name={project.name} src={project.coverImageUrl} />
      <div className="min-w-0 flex-1">
        <h3 className={TITLE}>
          <Link href={`/projects/${project.slug}`} className={STRETCH}>
            {project.name}
          </Link>
        </h3>
        {meta ? <p className={META}>{meta}</p> : null}
        <Labels>
          <DemoBadge id={project.id} />
          <Badge variant="muted">{PROJECT_STATUS[project.status] ?? project.status.replaceAll("_", " ")}</Badge>
          {project.verified ? <Badge variant="verify">Verified</Badge> : null}
        </Labels>
      </div>
      <Chevron />
    </article>
  );
}

export function GigResult({ gig, organisation = null }: Readonly<{ gig: GigPost; organisation?: HiringOrganisation }>) {
  // Same wording and seed-filler rule as /gigs (src/lib/domain/opening-facts).
  const fact = gigFacts(gig);
  const facts = dotted([fact.trade, fact.shift, fact.duration]);
  const where = dotted([fact.site, fact.start, fact.distance]);
  const pay = fact.pay;
  const state = gig.closedAt ? "Closed" : fact.full ? "Full" : "Open";
  // Seats left sit in a chip beside the state, as on the gig page, not at the end of the one-line facts
  // row, where a long shift label cut them off on a phone. A full or closed gig shows no count.
  const seats = state === "Open" ? fact.seats : null;
  return (
    <article className={ROW}>
      {organisation ? <OrgMark name={organisation.name} src={organisation.logoPath} className="self-start" /> : null}
      <div className="min-w-0 flex-1">
        <h3 className={TITLE}>
          <Link href={`/gigs/${gig.id}`} className={STRETCH}>
            {gig.title}
          </Link>
        </h3>
        <HiringLine organisation={organisation} />
        {facts ? <p className={cn(META, "tabular-nums")}>{facts}</p> : null}
        {where ? <p className={cn(META, "mt-0")}>{where}</p> : null}
        {pay ? <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">{pay}</p> : null}
        <Labels>
          <DemoBadge id={gig.id} />
          <Badge variant={state === "Open" ? "success" : state === "Full" ? "warning" : "muted"}>{state}</Badge>
          {seats ? <Badge variant="outline">{seats}</Badge> : null}
        </Labels>
      </div>
      <Chevron />
    </article>
  );
}

export function JobResult({ job, organisation = null }: Readonly<{ job: JobPost; organisation?: HiringOrganisation }>) {
  const employment = employmentTypeLabel(job.employmentType) ?? job.employmentType.replaceAll("_", " ");
  // Same seed-filler rule as /jobs (src/lib/domain/opening-facts).
  const fact = jobFacts(job);
  // Pay gets its own line, as on GigResult: at the end of a one-line facts row it was the part a phone cut off.
  const facts = dotted([fact.city, employment, fact.experience]);
  const pay = fact.pay;
  const skills = job.skills.slice(0, 4).join(", ");
  return (
    <article className={ROW}>
      {organisation ? <OrgMark name={organisation.name} src={organisation.logoPath} className="self-start" /> : null}
      <div className="min-w-0 flex-1">
        <h3 className={TITLE}>
          <Link href={`/jobs/${job.id}`} className={STRETCH}>
            {job.title}
          </Link>
        </h3>
        <HiringLine organisation={organisation} />
        {facts ? <p className={cn(META, "tabular-nums")}>{facts}</p> : null}
        {skills ? (
          <p className={cn(META, "mt-0")}>
            {skills}
            {job.skills.length > 4 ? ` +${job.skills.length - 4}` : ""}
          </p>
        ) : null}
        {pay ? <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">{pay}</p> : null}
        <Labels>
          <DemoBadge id={job.id} />
          <Badge variant={job.closedAt ? "muted" : "success"}>{job.closedAt ? "Closed" : "Open"}</Badge>
        </Labels>
      </div>
      <Chevron />
    </article>
  );
}
