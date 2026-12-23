import Link from "next/link";
import type { ReactNode } from "react";
import { Briefcase, CalendarClock, Hammer, MapPin, UserRound, Wrench, type LucideIcon } from "lucide-react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { OrgMonogram } from "@/components/identity/visuals";
import { OPENING_CARD, type OpeningOrg } from "@/features/jobs/opening-ui";
import { isDemoRecordId } from "@/lib/domain/demo";
import type { OpeningMatchReason, OpeningMatchReasonKind } from "@/lib/domain/opening-match";
import { gigFacts, jobFacts, leadingFacts, placeBesideName } from "@/lib/domain/opening-facts";
import { employmentTypeLabel } from "@/lib/domain/opening-filters";
import { postedAgo } from "@/lib/domain/posted-ago";
import { cn } from "@/lib/utils";
import type { GigPost, JobPost } from "@/lib/types/identity";

const REASON_ICON: Record<OpeningMatchReasonKind, LucideIcon> = {
  skill: Wrench,
  role: Briefcase,
  trade: Hammer,
  headline: UserRound,
  title: UserRound,
  locality: MapPin,
  city: MapPin,
  place: MapPin,
  work: CalendarClock,
};

/** What the member does carries the brand tint; where and how they work stays quiet. */
const STRONG_REASON: ReadonlySet<OpeningMatchReasonKind> = new Set(["skill", "role", "trade", "headline", "title"]);

/** Most reasons a card prints. The first ones are the strongest. */
const SHOWN_REASONS = 3;

/** Why an opening is on the member's "For you" strip, one small chip per reason. */
export function ForYouReasons({ reasons, className }: Readonly<{ reasons: OpeningMatchReason[]; className?: string }>) {
  if (reasons.length === 0) return null;
  return (
    <ul aria-label="Why it fits you" className={cn("flex flex-wrap gap-1.5", className)}>
      {reasons.slice(0, SHOWN_REASONS).map((reason) => {
        const Icon = REASON_ICON[reason.kind];
        return (
          <li
            key={`${reason.kind}:${reason.text}`}
            className={cn(
              "inline-flex max-w-full items-start gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium leading-[1.125rem]",
              STRONG_REASON.has(reason.kind)
                ? "bg-[color-mix(in_srgb,var(--brand)_8%,white)] text-brand"
                : "bg-surface-muted text-text-secondary",
            )}
          >
            <Icon aria-hidden className="mt-[3px] size-3 shrink-0" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{reason.text}</span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * One opening on the strip. The whole card is one link, stretched from the
 * title; the reasons sit under it so the card reads title, who and where, why.
 */
function ForYouCard({
  id,
  href,
  title,
  orgName,
  logoPath,
  place,
  reasons,
  foot,
  posted,
}: Readonly<{
  id: string;
  href: string;
  title: string;
  orgName: string | null;
  logoPath: string | null | undefined;
  place: string | null;
  reasons: OpeningMatchReason[];
  foot: ReactNode;
  posted: string | null;
}>) {
  const meta = leadingFacts([orgName, placeBesideName(orgName, place)], 2).join(" · ");
  return (
    <div
      className={cn(
        OPENING_CARD,
        "group relative flex w-full flex-col p-3.5 transition-colors duration-150 ease-out hover:border-border-strong motion-reduce:transition-none",
      )}
    >
      <div className="flex items-start gap-3">
        <OrgMonogram name={orgName} src={logoPath} size={40} />
        <div className="min-w-0 flex-1">
          <h3 className="type-card line-clamp-2 break-words text-foreground">
            <Link
              href={href}
              className="outline-none after:absolute after:inset-0 after:rounded-xl after:content-[''] group-hover:text-brand focus-visible:after:ring-2 focus-visible:after:ring-ring"
            >
              {title}
            </Link>
          </h3>
          {meta ? <p className="mt-0.5 truncate text-[13px] leading-5 text-muted-foreground">{meta}</p> : null}
        </div>
      </div>
      <ForYouReasons reasons={reasons} className="mt-3" />
      {foot || posted || isDemoRecordId(id) ? (
        <div className="mt-auto pt-3">
          {/* Pay has the card's full width and wraps rather than being cut; the Demo label and the date sit under it. */}
          <div className="border-t border-border pt-2.5 text-[13px] leading-5">
            {foot ? <p className="[overflow-wrap:anywhere]">{foot}</p> : null}
            {posted || isDemoRecordId(id) ? (
              <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-0.5 text-muted-foreground", foot ? "mt-1" : null)}>
                <DemoBadge id={id} />
                {posted ? (
                  <span className="whitespace-nowrap">
                    <span className="sr-only">Posted </span>
                    {posted}
                  </span>
                ) : null}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Separator() {
  return (
    <span aria-hidden className="mx-1 opacity-60">
      ·
    </span>
  );
}

export function ForYouJobCard({
  job,
  organisation,
  reasons,
  hrefBase = "/jobs",
}: Readonly<{
  job: JobPost;
  organisation: OpeningOrg | null;
  reasons: OpeningMatchReason[];
  hrefBase?: "/jobs" | "/careers";
}>) {
  const facts = jobFacts(job);
  return (
    <ForYouCard
      id={job.id}
      href={`${hrefBase}/${job.id}`}
      title={job.title}
      orgName={organisation?.name ?? null}
      logoPath={organisation?.logoPath}
      place={facts.city}
      reasons={reasons}
      posted={postedAgo(job.createdAt)}
      foot={
        <>
          <span className="text-text-secondary">{employmentTypeLabel(job.employmentType)}</span>
          {facts.pay ? (
            <>
              <Separator />
              <span className="font-semibold tabular-nums text-foreground">{facts.pay}</span>
            </>
          ) : null}
        </>
      }
    />
  );
}

export function ForYouGigCard({
  gig,
  organisation,
  reasons,
}: Readonly<{
  gig: GigPost;
  organisation: OpeningOrg | null;
  reasons: OpeningMatchReason[];
}>) {
  const facts = gigFacts(gig);
  // Pay first; without it, when the shift runs or starts.
  const lead = facts.pay ?? facts.shift ?? facts.start;
  return (
    <ForYouCard
      id={gig.id}
      href={`/gigs/${gig.id}`}
      title={gig.title}
      orgName={organisation?.name ?? null}
      logoPath={organisation?.logoPath}
      place={facts.site}
      reasons={reasons}
      posted={postedAgo(gig.createdAt)}
      foot={
        lead || facts.seats ? (
          <>
            {lead ? (
              <span className={cn("tabular-nums", facts.pay ? "font-semibold text-foreground" : "text-text-secondary")}>{lead}</span>
            ) : null}
            {facts.seats ? (
              <>
                {lead ? <Separator /> : null}
                <span className={cn("font-medium tabular-nums", facts.full ? "text-warning" : "text-brand")}>{facts.seats}</span>
              </>
            ) : null}
          </>
        ) : null
      }
    />
  );
}
