"use client";

import { useState } from "react";
import { Briefcase, CalendarClock, Clock, Eye, FolderKanban, Hammer, IndianRupee, MapPin, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { InitialsAvatar, orgInitials } from "@/components/identity/visuals";
import { seatsLeftText } from "@/lib/domain/opening-facts";
import { hueFromId } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";
import {
  employmentTypeLabel,
  gigDurationLabel,
  splitPostingList,
  type GigDraft,
  type JobDraft,
} from "@/lib/domain/posting-ui-readiness";

export type PreviewOrganisation = { id: string; name: string; logoPath: string | null; city: string | null } | null;

type PreviewProps =
  | { kind: "job"; values: JobDraft; organisation: PreviewOrganisation }
  | { kind: "gig"; values: GigDraft; organisation: PreviewOrganisation; projectName?: string | null };

function Placeholder({ children }: { children: React.ReactNode }) {
  return <span className="text-muted-foreground/80 italic">{children}</span>;
}

function MetaItem({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="inline-flex min-w-0 items-center gap-1.5 [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground">
      {icon}
      <span className="min-w-0 truncate">{children}</span>
    </li>
  );
}

function OrgLine({ organisation }: { organisation: PreviewOrganisation }) {
  const name = organisation?.name ?? "Your organisation";
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <InitialsAvatar
        initials={orgInitials(name)}
        hue={hueFromId(organisation?.id ?? name)}
        size={36}
        src={organisation?.logoPath}
        className="rounded-md ring-1 ring-border"
      />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-foreground">{name}</p>
        {organisation?.city ? <p className="truncate text-xs text-muted-foreground">{organisation.city}</p> : null}
      </div>
    </div>
  );
}

function ApplyStub({ label }: { label: string }) {
  // A visual stand-in for the real action; not focusable, not clickable.
  return (
    <span
      aria-hidden
      className="mt-4 inline-flex h-10 w-full select-none items-center justify-center rounded-full bg-brand text-sm font-medium text-primary-foreground opacity-90"
    >
      {label}
    </span>
  );
}

function JobPreviewCard({ values, organisation }: { values: JobDraft; organisation: PreviewOrganisation }) {
  const skills = splitPostingList(values.skills);
  const responsibilities = splitPostingList(values.responsibilities).slice(0, 3);
  const type = employmentTypeLabel(values.employmentType);
  return (
    <article className="rounded-lg border border-border bg-white p-4">
      <OrgLine organisation={organisation} />
      <h3 className="mt-3 font-display text-xl leading-tight break-words text-foreground">
        {values.title.trim() || <Placeholder>Job title</Placeholder>}
      </h3>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 text-[13px] text-text-secondary">
        {type ? <MetaItem icon={<Briefcase />}>{type}</MetaItem> : null}
        <MetaItem icon={<MapPin />}>{values.city.trim() || <Placeholder>City</Placeholder>}</MetaItem>
        {values.experienceLabel.trim() ? <MetaItem icon={<Clock />}>{values.experienceLabel.trim()}</MetaItem> : null}
      </ul>
      <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <IndianRupee className="size-4 text-verify" aria-hidden />
        {values.salaryLabel.trim() || <Placeholder>Compensation not shown</Placeholder>}
      </p>
      {skills.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Skills">
          {skills.slice(0, 6).map((skill, index) => (
            <li key={`${index}-${skill}`} className="rounded-full border border-border px-2.5 py-0.5 text-xs text-text-secondary">
              {skill}
            </li>
          ))}
          {skills.length > 6 ? <li className="px-1 py-0.5 text-xs text-muted-foreground">+{skills.length - 6} more</li> : null}
        </ul>
      ) : null}
      <div className="mt-3 border-t border-border pt-3">
        <p className="type-micro">Overview</p>
        <p className="mt-1 line-clamp-5 whitespace-pre-line break-words text-sm leading-6 text-text-secondary">
          {values.description.trim() || <Placeholder>Your overview shows here.</Placeholder>}
        </p>
        {responsibilities.length > 0 ? (
          <>
            <p className="type-micro mt-3">Responsibilities</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm leading-6 text-text-secondary">
              {responsibilities.map((item, index) => (
                <li key={`${index}-${item}`} className="break-words">
                  {item}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
      <ApplyStub label="Apply with your passport" />
    </article>
  );
}

function GigPreviewCard({
  values,
  organisation,
  projectName,
}: {
  values: GigDraft;
  organisation: PreviewOrganisation;
  projectName?: string | null;
}) {
  const seats = /^\d{1,4}$/.test(values.seats.trim()) ? Number.parseInt(values.seats.trim(), 10) : null;
  // Worded as the published gig page and board rows word it ("2 seats left"). A full gig says so in its badge.
  const seatsText = seats != null && seats > 0 ? seatsLeftText(seats) : null;
  const duration = gigDurationLabel(values.duration);
  const distance = values.distanceKm.trim();
  return (
    <article className="rounded-lg border border-border bg-white p-4">
      <OrgLine organisation={organisation} />
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {values.trade.trim() ? (
          <Badge variant="outline" className="gap-1">
            <Hammer className="size-3" aria-hidden />
            {values.trade.trim()}
          </Badge>
        ) : null}
        {duration ? <Badge variant="muted">{duration}</Badge> : null}
        {seats === 0 ? <Badge variant="muted">Full</Badge> : null}
      </div>
      <h3 className="mt-2 font-display text-xl leading-tight break-words text-foreground">
        {values.title.trim() || <Placeholder>Gig title</Placeholder>}
      </h3>
      {/* Pay first, then When, in the order the published gig page lists its facts. */}
      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-md bg-surface-muted px-3 py-2">
          <dt className="type-micro">Pay</dt>
          <dd className="mt-0.5 font-medium break-words text-foreground">
            {values.payLabel.trim() || <Placeholder>Not set</Placeholder>}
          </dd>
        </div>
        <div className="rounded-md bg-surface-muted px-3 py-2">
          <dt className="type-micro">When</dt>
          <dd className="mt-0.5 font-medium break-words text-foreground">
            {values.startLabel.trim() || <Placeholder>Not set</Placeholder>}
          </dd>
        </div>
      </dl>
      <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-[13px] text-text-secondary">
        <MetaItem icon={<MapPin />}>
          {values.siteName.trim() || <Placeholder>Site or city</Placeholder>}
          {distance && /^\d/.test(distance) ? ` · ${distance} km` : ""}
        </MetaItem>
        {values.shiftLabel.trim() ? <MetaItem icon={<CalendarClock />}>{values.shiftLabel.trim()}</MetaItem> : null}
        {seatsText ? <MetaItem icon={<Users />}>{seatsText}</MetaItem> : null}
      </ul>
      {projectName ? (
        // Neutral on purpose: linking a project says nothing about verification, and the gig page shows no mark.
        <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-text-secondary">
          <FolderKanban className="size-3.5 text-muted-foreground" aria-hidden />
          On project: {projectName}
        </p>
      ) : null}
      <div className="mt-3 border-t border-border pt-3">
        <p className="type-micro">What workers should know</p>
        <p className="mt-1 line-clamp-5 whitespace-pre-line break-words text-sm leading-6 text-text-secondary">
          {values.description.trim() || <Placeholder>Site access, tools to bring, who to report to.</Placeholder>}
        </p>
      </div>
      <ApplyStub label={seats === 0 ? "Gig is full" : "Apply for this gig"} />
    </article>
  );
}

function PreviewBody(props: PreviewProps) {
  return props.kind === "job" ? (
    <JobPreviewCard values={props.values} organisation={props.organisation} />
  ) : (
    <GigPreviewCard values={props.values} organisation={props.organisation} projectName={props.projectName} />
  );
}

/**
 * posting-live-preview: the listing as candidates will see it, updated as the
 * poster types. A side panel on desktop and a sheet behind a button on phones.
 */
export function PostingPreview(props: PreviewProps & { className?: string }) {
  const [open, setOpen] = useState(false);
  const noun = props.kind === "job" ? "job" : "gig";
  // The gig form speaks of workers; a job listing is read by candidates.
  const audience = props.kind === "gig" ? "workers" : "candidates";
  return (
    <div className={cn("min-w-0", props.className)}>
      <section aria-labelledby="posting-preview-heading" className="hidden lg:block">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 id="posting-preview-heading" className="type-micro flex items-center gap-1.5">
            <Eye className="size-3.5" aria-hidden />
            Live preview
          </h2>
          <span className="text-xs text-muted-foreground">As {audience} see it</span>
        </div>
        <div className="motion-safe:transition-opacity">
          <PreviewBody {...props} />
        </div>
      </section>

      <Button
        type="button"
        variant="outline"
        className="h-11 w-full lg:hidden"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <Eye aria-hidden />
        Preview {noun} listing
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-surface-muted">
          <DialogTitle>Listing preview</DialogTitle>
          <DialogDescription className="mt-1">How {audience} will see this {noun} once it is published.</DialogDescription>
          <div className="mt-3">
            <PreviewBody {...props} />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
