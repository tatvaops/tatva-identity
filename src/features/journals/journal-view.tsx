import Link from "next/link";
import { format } from "date-fns";
import { Info, MapPin, Sparkles } from "lucide-react";
import { PhotoFrame } from "@/components/identity/media-photo";
import { DemoBadge } from "@/components/identity/demo-badge";
import { YoutubeEmbed } from "@/components/identity/youtube-embed";
import { PageHeader } from "@/components/ui/section";
import { HealthChip } from "@/features/journals/journals-feed";
import { EntryFieldNotes, SiteJournalEntryComposer } from "@/features/journals/journal-forms";
import { EntryControls, InvitationBanner, JournalOwnerToolbar, JournalPeoplePanel } from "@/features/journals/journal-manage";
import type { FieldNoteView, SiteJournalProject, SiteJournalTimelineEntry } from "@/lib/domain/site-journal";
import { siteJournalPath } from "@/lib/domain/site-journal-routes";
import { cn } from "@/lib/utils";

const RISK_COPY: Record<"low" | "medium" | "high", { label: string; className: string; marker: string }> = {
  low: { label: "Low risk", className: "border-border text-text-secondary", marker: "bg-white border-border-strong" },
  medium: { label: "Medium risk", className: "border-warning/30 bg-warning/5 text-warning", marker: "bg-warning border-warning" },
  high: { label: "High risk", className: "border-destructive/30 bg-destructive/5 text-destructive", marker: "bg-destructive border-destructive" },
};

const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  pending_review: "In review",
  published: "Published",
  archived: "Archived",
};

const VISIBILITY_LABEL: Record<SiteJournalProject["visibility"], string> = {
  public: "Public",
  unlisted: "Unlisted · link only",
  private: "Private",
};

function statusLabel(status: string) {
  return STATUS_LABEL[status] ?? status.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase());
}

function safeDate(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : format(date, "d MMM yyyy");
}

function Chip({ children, className }: Readonly<{ children: React.ReactNode; className?: string }>) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-sm border border-border bg-white px-1.5 py-0.5 text-[11px] font-medium text-text-secondary",
        className,
      )}
    >
      {children}
    </span>
  );
}

function EntryMedia({ entry }: Readonly<{ entry: SiteJournalTimelineEntry }>) {
  if (entry.media.length === 0) return null;
  return (
    <div className={cn("mt-4 grid gap-2", entry.media.length > 1 && "sm:grid-cols-2")}>
      {entry.media.map((item) =>
        item.type === "video" ? (
          <YoutubeEmbed key={item.url} url={item.url} title={item.caption ?? entry.title} />
        ) : (
          <figure key={item.url} className="min-w-0">
            <PhotoFrame
              src={item.url}
              alt={item.caption ?? `Week ${entry.weekNumber} site photo`}
              className="aspect-[4/3] w-full rounded-md"
            />
            {item.caption ? <figcaption className="mt-1.5 text-xs text-muted-foreground">{item.caption}</figcaption> : null}
          </figure>
        ),
      )}
    </div>
  );
}

function TimelineEntryItem({
  entry,
  slug,
  notes,
  signedIn,
  viewerId,
}: Readonly<{
  entry: SiteJournalTimelineEntry;
  slug: string;
  notes: FieldNoteView[];
  signedIn: boolean;
  viewerId?: string | null;
}>) {
  const risk = RISK_COPY[entry.riskLevel] ?? RISK_COPY.low;
  const place = [entry.locationContext.area, entry.locationContext.city, entry.locationContext.region]
    .filter(Boolean)
    .join(", ");
  const posted = safeDate(entry.createdAt);
  return (
    <li className="relative pl-9 sm:pl-14">
      <span
        className={cn("absolute left-1 top-5 size-3.5 rounded-full border-2 ring-4 ring-background sm:left-3", risk.marker)}
        aria-hidden
      />
      <article className="rounded-lg border border-border bg-white p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-foreground">Week {entry.weekNumber}</span>
          <span className="text-border-strong" aria-hidden>
            ·
          </span>
          <span className="text-xs text-muted-foreground">{entry.entryType}</span>
          <Chip className={cn("ml-auto", risk.className)}>{risk.label}</Chip>
        </div>
        <h3 className="type-card mt-2 break-words sm:mt-2.5">{entry.title}</h3>
        {place || posted ? (
          <p className="type-meta mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            {place ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3" aria-hidden />
                {place}
              </span>
            ) : null}
            {posted ? <span>Posted {posted}</span> : null}
          </p>
        ) : null}
        <p className="mt-3 whitespace-pre-line break-words text-sm leading-6 text-text-secondary">{entry.content}</p>
        {entry.tags.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Tags">
            {entry.tags.map((tag) => (
              <li key={tag}>
                <Chip>{tag}</Chip>
              </li>
            ))}
          </ul>
        ) : null}
        {entry.aiInsight ? (
          <div className="mt-4 rounded-md border border-brand/20 bg-secondary/60 px-3 py-2.5">
            <p className="type-micro flex items-center gap-1.5 text-brand">
              <Sparkles className="size-3" aria-hidden />
              AI-assisted note
            </p>
            <p className="mt-1 text-sm leading-6 text-text-secondary">{entry.aiInsight}</p>
          </div>
        ) : null}
        <EntryMedia entry={entry} />
        <EntryControls
          slug={slug}
          entryId={entry.id}
          entryTitle={entry.title}
          canEdit={entry.canEdit}
          canDelete={entry.canDelete}
          defaults={{
            weekNumber: entry.weekNumber,
            entryType: entry.entryType,
            title: entry.title,
            content: entry.content,
            riskLevel: entry.riskLevel,
            tags: entry.tags,
            city: entry.locationContext.city,
            region: entry.locationContext.region,
            media: entry.media,
          }}
        />
        <div className="mt-5 border-t border-border pt-4">
          <EntryFieldNotes slug={slug} entryId={entry.id} notes={notes} signedIn={signedIn} viewerId={viewerId} />
        </div>
      </article>
    </li>
  );
}

export function SiteJournalView({
  journal,
  notes,
  signedIn,
  viewerId,
}: Readonly<{
  journal: SiteJournalProject;
  notes: Record<string, FieldNoteView[]>;
  signedIn: boolean;
  viewerId?: string | null;
}>) {
  const owner = Boolean(viewerId) && journal.viewerRole === "owner" && journal.ownerId === viewerId;
  const member = journal.viewerRole === "owner" || journal.viewerRole === "contributor";
  const started = safeDate(journal.timeline.started);
  // When there is no place line, the header body already shows the description.
  const placeLine = [journal.city, journal.region, journal.budgetRange].filter(Boolean).join(" · ");
  const entryCount = journal.timelineEntries.length;
  const signals = [
    { label: "Procurement", value: journal.procurementSignal },
    { label: "Execution", value: journal.executionStatus },
    { label: "Latest high-risk entry", value: journal.aiRiskPulse },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-10 sm:space-y-5 sm:pb-12">
      <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
        <PageHeader
          eyebrow="IDENTITI · execution diary"
          title={journal.title}
          body={placeLine || journal.description}
          className="mb-3 sm:mb-4"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <DemoBadge id={journal.id} />
          <HealthChip health={journal.health} />
          <Chip>{statusLabel(journal.status)}</Chip>
          {member ? <Chip>{VISIBILITY_LABEL[journal.visibility]}</Chip> : null}
          {journal.projectType ? <Chip>{journal.projectType}</Chip> : null}
          <Chip className="font-semibold text-foreground">Week {journal.timeline.week}</Chip>
          {started ? <Chip>Started {started}</Chip> : null}
        </div>
      </div>

      {owner ? <JournalOwnerToolbar journal={journal} /> : null}
      {journal.viewerRole === "invited" ? <InvitationBanner journal={journal} /> : null}

      <aside
        className="flex gap-2.5 rounded-lg border border-border bg-surface-muted px-3.5 py-2.5 text-sm leading-6 text-text-secondary sm:gap-3 sm:px-4 sm:py-3"
        aria-label="What this page is"
      >
        <Info className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <p>
          <span className="font-medium text-foreground">Execution diary, not a verified project.</span> Weekly notes are
          written by the journal owner and contributors. IDENTITI has not verified the work, and this page does not hire
          or quote.
        </p>
      </aside>

      {journal.mediaCover ? (
        <PhotoFrame
          src={journal.mediaCover}
          alt={`${journal.title} site journal cover`}
          className="aspect-[16/9] w-full rounded-lg sm:aspect-[21/9]"
          fallback={false}
        />
      ) : null}

      {journal.description && placeLine ? (
        <section>
          <h2 className="type-micro">About this site</h2>
          <p className="type-lead mt-1.5 max-w-3xl whitespace-pre-line break-words sm:mt-2">{journal.description}</p>
        </section>
      ) : null}

      {journal.aiSummary ? (
        <section className="rounded-lg border border-brand/20 bg-secondary/60 p-3.5 sm:p-4">
          <h2 className="type-micro flex items-center gap-1.5 text-brand">
            <Sparkles className="size-3.5" aria-hidden />
            AI-assisted summary
          </h2>
          <p className="mt-1.5 text-sm leading-6 text-text-secondary sm:mt-2">{journal.aiSummary}</p>
          <p className="mt-1.5 text-xs text-muted-foreground sm:mt-2">Generated only from journal fields and weekly entries.</p>
        </section>
      ) : null}

      <section aria-labelledby="journal-signals">
        <h2 id="journal-signals" className="sr-only">
          Latest signals
        </h2>
        <dl className="grid gap-px overflow-hidden rounded-lg border border-border bg-border md:grid-cols-3">
          {signals.map((signal) => (
            <div key={signal.label} className="min-w-0 bg-white px-3.5 py-3 sm:px-5 sm:py-4">
              <dt className="type-micro">{signal.label}</dt>
              <dd className="mt-1 break-words text-sm leading-6 text-foreground sm:mt-1.5">{signal.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-1.5 text-xs text-muted-foreground sm:mt-2">Taken from the most recent weekly entries of each type.</p>
      </section>

      <JournalPeoplePanel journal={journal} />

      {journal.canEdit ? <SiteJournalEntryComposer slug={journal.slug} /> : null}

      <section aria-labelledby="journal-timeline" className="space-y-4 sm:space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="journal-timeline" className="type-section">
            Weekly timeline
          </h2>
          {entryCount > 0 ? (
            <p className="type-meta">
              {entryCount} {entryCount === 1 ? "entry" : "entries"} · newest first
            </p>
          ) : null}
        </div>
        {entryCount === 0 ? (
          <div className="rounded-lg border border-dashed border-border-strong bg-surface-muted/60 px-3.5 py-5 sm:px-5 sm:py-6">
            <p className="type-micro">No weekly entries yet</p>
            <p className="mt-1.5 max-w-lg text-sm leading-6 text-text-secondary sm:mt-2">
              Each week the journal owner records what changed on site — procurement, labour, milestones and risk.
              {journal.canEdit ? " Add the first entry with the form above." : " Entries will appear here as they are posted."}
            </p>
          </div>
        ) : (
          <ol className="relative space-y-4 sm:space-y-5 before:absolute before:bottom-2 before:left-[0.6875rem] before:top-2 before:w-px before:bg-border sm:before:left-[1.1875rem]">
            {journal.timelineEntries.map((entry) => (
              <TimelineEntryItem
                key={entry.id}
                entry={entry}
                slug={journal.slug}
                notes={notes[entry.id] ?? []}
                signedIn={signedIn}
                viewerId={viewerId}
              />
            ))}
          </ol>
        )}
      </section>

      {journal.similarProjects.length > 0 ? (
        <section aria-labelledby="journal-related">
          <h2 id="journal-related" className="type-section">
            Related journals
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {journal.similarProjects.map((slug) => (
              <li key={slug}>
                <Link
                  href={siteJournalPath(slug)}
                  className="inline-flex min-h-11 items-center rounded-md border border-border bg-white px-3 text-sm font-medium text-brand hover:border-border-strong hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9"
                >
                  {slug}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
