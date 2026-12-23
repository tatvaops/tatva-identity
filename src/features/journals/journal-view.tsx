import Link from "next/link";
import { ChevronRight, ClipboardList, HardHat, Info, MapPin, ShieldAlert, Sparkles } from "lucide-react";
import { PhotoFrame } from "@/components/identity/media-photo";
import { DemoBadge } from "@/components/identity/demo-badge";
import { YoutubeEmbed } from "@/components/identity/youtube-embed";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { MASTHEAD_BODY, MASTHEAD_EYEBROW, MASTHEAD_TITLE } from "@/features/identiti/directory-masthead";
import { HealthChip } from "@/features/journals/journals-feed";
import { EntryFieldNotes, SiteJournalEntryComposer } from "@/features/journals/journal-forms";
import { EntryControls, InvitationBanner, JournalOwnerToolbar, JournalPeoplePanel } from "@/features/journals/journal-manage";
import { JournalReadingProgress } from "@/features/journals/journal-reading-progress";
import { JournalTimelineLayout } from "@/features/journals/journal-week-navigator";
import { entryAnchorId } from "@/lib/domain/journal-ui-draft";
import { openingFactValue } from "@/lib/domain/opening-facts";
import { initialsFromName } from "@/lib/domain/passport-strength";
import {
  entryTypeLabel,
  journalDateLabel,
  journalWeekAt,
  type FieldNoteView,
  type SiteJournalProject,
  type SiteJournalTimelineEntry,
} from "@/lib/domain/site-journal";
import { siteJournalPath } from "@/lib/domain/site-journal-routes";
import { OPERATOR_NAME } from "@/lib/trust/content";
import { cn } from "@/lib/utils";

const RISK_COPY: Record<"low" | "medium" | "high", { label: string; variant: BadgeVariant; marker: string }> = {
  low: { label: "Low risk", variant: "outline", marker: "bg-white border-border-strong" },
  medium: { label: "Medium risk", variant: "warning", marker: "bg-warning border-warning" },
  high: { label: "High risk", variant: "danger", marker: "bg-destructive border-destructive" },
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

/** "9 Dec 2026" in India time, not the server's zone. */
function safeDate(value: string | null | undefined) {
  return journalDateLabel(value);
}

/** Plain fact chip, in the product's one chip shape. */
function Chip({
  children,
  className,
  variant = "outline",
}: Readonly<{ children: React.ReactNode; className?: string; variant?: BadgeVariant }>) {
  return (
    <Badge variant={variant} className={className}>
      {children}
    </Badge>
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
  notesFailed,
  signedIn,
  viewerId,
}: Readonly<{
  entry: SiteJournalTimelineEntry;
  slug: string;
  notes: FieldNoteView[];
  notesFailed: boolean;
  signedIn: boolean;
  viewerId?: string | null;
}>) {
  const risk = RISK_COPY[entry.riskLevel] ?? RISK_COPY.low;
  const place = [entry.locationContext.area, entry.locationContext.city, entry.locationContext.region]
    .filter(Boolean)
    .join(", ");
  const posted = safeDate(entry.createdAt);
  return (
    <li
      id={entryAnchorId(entry.id)}
      tabIndex={-1}
      className="relative scroll-mt-24 pl-9 outline-none sm:pl-14 [&:focus-visible>article]:ring-2 [&:focus-visible>article]:ring-ring"
    >
      <span
        className={cn("absolute left-1 top-5 size-3.5 rounded-full border-2 ring-4 ring-background sm:left-3", risk.marker)}
        aria-hidden
      />
      <article className="rounded-2xl border border-border bg-white p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-foreground">Week {entry.weekNumber}</span>
          <span className="text-border-strong" aria-hidden>
            ·
          </span>
          <span className="text-xs text-muted-foreground">{entryTypeLabel(entry.entryType)}</span>
          <Chip className="ml-auto" variant={risk.variant}>
            {risk.label}
          </Chip>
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
        <p className="mt-3 max-w-3xl whitespace-pre-line break-words text-sm leading-6 text-text-secondary">{entry.content}</p>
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
          <EntryFieldNotes
            slug={slug}
            entryId={entry.id}
            notes={notes}
            notesFailed={notesFailed}
            signedIn={signedIn}
            viewerId={viewerId}
          />
        </div>
      </article>
    </li>
  );
}

export function SiteJournalView({
  journal,
  notes,
  notesFailed = false,
  signedIn,
  viewerId,
}: Readonly<{
  journal: SiteJournalProject;
  notes: Record<string, FieldNoteView[]>;
  /** The notes could not be read: say so under each entry instead of "no notes yet". */
  notesFailed?: boolean;
  signedIn: boolean;
  viewerId?: string | null;
}>) {
  const owner = Boolean(viewerId) && journal.viewerRole === "owner" && journal.ownerId === viewerId;
  const member = journal.viewerRole === "owner" || journal.viewerRole === "contributor";
  const started = safeDate(journal.timeline.started);
  // When there is no place line, the header body already shows the description.
  // Seeded journals carry a filler budget ("Demonstration range"), which says nothing: it is dropped.
  const placeLine = [journal.city, journal.region, openingFactValue(journal.budgetRange)].filter(Boolean).join(" · ");
  const entryCount = journal.timelineEntries.length;
  // A new entry starts at the site's current week by its start date (India time); without a
  // readable date, at the week after the latest entry.
  const entryWeek = journalWeekAt(journal.timeline.started) ?? (entryCount > 0 ? journal.timeline.week + 1 : 1);
  const signals = [
    { label: "Procurement", value: journal.procurementSignal, icon: ClipboardList },
    { label: "Execution", value: journal.executionStatus, icon: HardHat },
    { label: "Latest high-risk entry", value: journal.aiRiskPulse, icon: ShieldAlert },
  ];

  return (
    <div id="journal-reading-root" className="space-y-5 pb-8 sm:space-y-6 sm:pb-10">
      <JournalReadingProgress targetId="journal-reading-root" />
      {/* Hero card: the journal's own cover (or its first entry photo) beside the title; the
          shared light surface stands in when the journal has no photo yet. */}
      <header className="grid overflow-hidden rounded-2xl border border-border bg-white motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500 sm:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <PhotoFrame
          src={journal.mediaCover}
          alt={journal.mediaCover ? `${journal.title} site journal cover` : ""}
          // The same initials as the journal's card in the list.
          fallbackLabel={initialsFromName(journal.title)}
          className={cn(
            "w-full border-b border-border sm:order-2 sm:aspect-auto sm:h-full sm:min-h-52 sm:border-b-0 sm:border-l",
            journal.mediaCover ? "aspect-[16/9]" : "aspect-[3/1]",
          )}
        />
        <div className="min-w-0 p-4 sm:p-6">
          <p className={MASTHEAD_EYEBROW}>Site journal</p>
          <h1 className={cn(MASTHEAD_TITLE, "mt-1.5")}>{journal.title}</h1>
          {placeLine || journal.description ? <p className={MASTHEAD_BODY}>{placeLine || journal.description}</p> : null}
          <div className="mt-3.5 flex flex-wrap items-center gap-1.5 sm:mt-4">
            <DemoBadge id={journal.id} />
            {/* A new journal's health is the stored default, not anyone's assessment: like the week, it waits for an entry. */}
            {entryCount > 0 ? <HealthChip health={journal.health} /> : null}
            <Chip>{statusLabel(journal.status)}</Chip>
            {member ? <Chip>{VISIBILITY_LABEL[journal.visibility]}</Chip> : null}
            {journal.projectType ? <Chip>{journal.projectType}</Chip> : null}
            {/* The week comes from the latest entry; with no entry yet there is no week to show. */}
            {entryCount > 0 ? <Chip className="font-semibold text-foreground">Week {journal.timeline.week}</Chip> : null}
            {started ? <Chip>Started {started}</Chip> : null}
          </div>
        </div>
      </header>

      {owner ? <JournalOwnerToolbar journal={journal} /> : null}
      {journal.viewerRole === "invited" ? <InvitationBanner journal={journal} /> : null}

      <aside
        className="flex gap-2.5 rounded-2xl border border-border bg-white px-4 py-3 text-sm leading-6 text-text-secondary shadow-[var(--shadow-xs)]"
        aria-label="What this page is"
      >
        <Info className="mt-1 size-4 shrink-0 text-brand" aria-hidden />
        <p>
          <span className="font-medium text-foreground">Site journal, not a verified project.</span> Written by the owner and
          contributors; {OPERATOR_NAME} reviews journals before publishing but has not verified the work.
        </p>
      </aside>

      {journal.description && placeLine ? (
        <section className="rounded-2xl border border-border bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
          <h2 className="type-micro">About this site</h2>
          <p className="type-lead mt-2 max-w-3xl whitespace-pre-line break-words">{journal.description}</p>
        </section>
      ) : null}

      {journal.aiSummary ? (
        <section className="rounded-lg border border-brand/20 bg-secondary/60 p-3.5 sm:p-4">
          <h2 className="type-micro flex items-center gap-1.5 text-brand">
            <Sparkles className="size-3.5" aria-hidden />
            AI-assisted summary
          </h2>
          <p className="mt-1.5 max-w-3xl text-sm leading-6 text-text-secondary sm:mt-2">{journal.aiSummary}</p>
          <p className="mt-1.5 text-xs text-muted-foreground sm:mt-2">Generated only from journal fields and weekly entries.</p>
        </section>
      ) : null}

      {/* The signals are read from weekly entries. Before the first one, the timeline's empty state says so once. */}
      {entryCount > 0 ? (
        <section aria-labelledby="journal-signals">
          <h2 id="journal-signals" className="sr-only">
            Latest signals
          </h2>
          <dl className="grid gap-3 md:grid-cols-3">
            {signals.map((signal) => (
              <div key={signal.label} className="min-w-0 rounded-2xl border border-border bg-white p-4 shadow-[var(--shadow-card)] sm:p-5">
                <dt className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  <signal.icon className="size-3.5 text-brand" aria-hidden />
                  {signal.label}
                </dt>
                <dd className="mt-2 break-words text-[15px] font-medium leading-6 text-foreground">{signal.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-1.5 text-xs text-muted-foreground sm:mt-2">Taken from the most recent weekly entries of each type.</p>
        </section>
      ) : null}

      <JournalPeoplePanel journal={journal} />

      {journal.canEdit ? (
        <SiteJournalEntryComposer
          slug={journal.slug}
          viewerId={viewerId}
          defaults={{ weekNumber: entryWeek, city: journal.city, region: journal.region }}
          // The first entry is the point of a new journal; after that the timeline comes first.
          startCollapsed={entryCount > 0}
        />
      ) : null}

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
          <JournalTimelineLayout
            entries={journal.timelineEntries.map((entry) => ({
              id: entry.id,
              weekNumber: entry.weekNumber,
              title: entry.title,
              riskLevel: entry.riskLevel,
            }))}
          >
            <ol className="relative space-y-4 sm:space-y-5 before:absolute before:bottom-2 before:left-[0.6875rem] before:top-2 before:w-px before:bg-border sm:before:left-[1.1875rem]">
              {journal.timelineEntries.map((entry) => (
                <TimelineEntryItem
                  key={entry.id}
                  entry={entry}
                  slug={journal.slug}
                  notes={notes[entry.id] ?? []}
                  notesFailed={notesFailed}
                  signedIn={signedIn}
                  viewerId={viewerId}
                />
              ))}
            </ol>
          </JournalTimelineLayout>
        )}
      </section>

      {journal.relatedJournals.length > 0 ? (
        <section aria-labelledby="journal-related">
          <h2 id="journal-related" className="type-section">
            Related journals
          </h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {journal.relatedJournals.map((related) => (
              <li key={related.slug} className="min-w-0">
                <Link
                  href={siteJournalPath(related.slug)}
                  className="group flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border bg-white px-3.5 py-2 text-sm font-medium text-foreground transition-colors duration-150 hover:border-border-strong hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:min-h-10"
                >
                  <span className="min-w-0 truncate">{related.title}</span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground group-hover:text-brand" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
