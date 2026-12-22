"use client";

import Link from "next/link";
import { useCallback, useState, type ReactNode } from "react";
import { Activity, ArrowRight, CalendarDays, Camera, ChevronRight, MapPin, MessageSquareText, Plus } from "lucide-react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { MediaSurfaceFallback } from "@/components/identity/media-photo";
import { InitialsAvatar } from "@/components/identity/visuals";
import { WatchedImg } from "@/components/identity/watched-img";
import { EmptyState } from "@/components/states/empty-state";
import { SampleFold } from "@/components/states/sample-fold";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DIRECTORY_STRETCH } from "@/components/cards/directory-list";
import { DirectoryToolbar } from "@/features/identiti/directory-kit";
import { MASTHEAD_BODY, MASTHEAD_EYEBROW, MASTHEAD_TITLE } from "@/features/identiti/directory-masthead";
import {
  DIRECTORY_CARD,
  DIRECTORY_CARD_LINK,
  DIRECTORY_CTA,
  DIRECTORY_CTA_QUIET,
  DIRECTORY_TEXT_LINK,
  keepDashWithWord,
  meaningfulSummary,
} from "@/features/identiti/directory-shared";
import { JournalTime } from "@/features/journals/journal-time";
import { formatCount } from "@/lib/domain/count-line";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import {
  entryTypeLabel,
  journalActivityAt,
  journalDateLabel,
  journalPhotoAlt,
  journalPhotos,
  journalPulseLine,
  journalWeekStrip,
  journalWeekStripCaption,
  journalWeekStripSummary,
  startJournalHref,
  type JournalPhoto,
  type JournalPulse,
  type JournalWeekStrip,
  type RiskLevel,
  type SiteJournalProject,
} from "@/lib/domain/site-journal";
import { SITE_JOURNALS_PATH, siteJournalPath } from "@/lib/domain/site-journal-routes";
import { publicMediaUrl } from "@/lib/media/public-url";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Site health                                                         */
/* ------------------------------------------------------------------ */

/**
 * Health as the journal's owner or operators set it. "Stable" is a calm neutral
 * chip with a brand dot: green is kept for completed checks, amber for things
 * that need attention and red for risk.
 */
const HEALTH_COPY: Record<SiteJournalProject["health"], { label: string; variant: BadgeVariant; dot: string }> = {
  stable: { label: "Stable", variant: "neutral", dot: "bg-brand" },
  watch: { label: "Procurement watch", variant: "warning", dot: "bg-warning" },
  risk: { label: "Delay risk", variant: "danger", dot: "bg-destructive" },
};

export function HealthChip({
  health,
  className,
  size,
}: Readonly<{ health: SiteJournalProject["health"]; className?: string; size?: "sm" | "md" }>) {
  const copy = HEALTH_COPY[health] ?? HEALTH_COPY.stable;
  return (
    <Badge variant={copy.variant} size={size} className={className}>
      <span className={cn("size-1.5 shrink-0 rounded-full", copy.dot)} aria-hidden />
      <span className="sr-only">Site health: </span>
      {copy.label}
    </Badge>
  );
}

type Filters = { q?: string; city?: string; projectType?: string; risk?: string };

/** Values of the `risk` parameter. "All" is the absence of the parameter. */
const HEALTH_FILTERS: ReadonlyArray<readonly [SiteJournalProject["health"], string]> = [
  ["stable", HEALTH_COPY.stable.label],
  ["watch", HEALTH_COPY.watch.label],
  ["risk", HEALTH_COPY.risk.label],
];

/** "9 Dec 2026" in India time, the same on the server and in the browser. Kept for existing importers. */
export function entryDate(value: string | undefined) {
  return journalDateLabel(value);
}

function count(value: number, one: string, many: string) {
  return `${formatCount(value)} ${value === 1 ? one : many}`;
}

/* ------------------------------------------------------------------ */
/* Week strip                                                          */
/* ------------------------------------------------------------------ */

/** Cell colour per week: the highest risk logged that week, or an empty cell when nothing was logged. */
const CELL_TONE: Record<RiskLevel | "empty", string> = {
  empty: "bg-[color-mix(in_srgb,var(--foreground)_9%,white)]",
  low: "bg-[color-mix(in_srgb,var(--brand)_72%,white)]",
  medium: "bg-warning",
  high: "bg-destructive",
};

/** One cell per week, oldest on the left. Decorative: callers give the words (journalWeekStripSummary). */
function WeekCells({ strip, compact = false, className }: Readonly<{ strip: JournalWeekStrip; compact?: boolean; className?: string }>) {
  return (
    <span aria-hidden className={cn("flex min-w-0 items-center", compact ? "gap-0.5" : "gap-[3px]", className)}>
      {strip.cells.map((cell) => (
        <span
          key={cell.week}
          className={cn(
            "block rounded-[2px]",
            compact ? "h-1.5 w-2 shrink-0" : "h-2 min-w-0 max-w-6 flex-1",
            CELL_TONE[cell.risk ?? "empty"],
          )}
        />
      ))}
    </span>
  );
}

function LegendKey({ tone, label }: Readonly<{ tone: RiskLevel; label: string }>) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={cn("size-2 rounded-[2px]", CELL_TONE[tone])} />
      {label}
    </span>
  );
}

/**
 * The journal's weeks at a glance: how far the site has come ("Week 12"), how
 * steadily it was logged, and where risk was recorded.
 */
function JournalTimelineStrip({ strip }: Readonly<{ strip: JournalWeekStrip }>) {
  const caption = journalWeekStripCaption(strip);
  return (
    <div className="mt-3.5 min-w-0">
      <div aria-hidden>
        <div className="flex min-w-0 items-baseline justify-between gap-3">
          <span className="shrink-0 text-[13px] font-semibold tabular-nums text-foreground">Week {strip.latestWeek}</span>
          {caption ? <span className="min-w-0 truncate text-xs tabular-nums text-muted-foreground">{caption}</span> : null}
        </div>
        <WeekCells strip={strip} className="mt-1.5" />
        {strip.highWeeks + strip.mediumWeeks > 0 ? (
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] leading-4 text-muted-foreground">
            {strip.highWeeks > 0 ? <LegendKey tone="high" label="High risk" /> : null}
            {strip.mediumWeeks > 0 ? <LegendKey tone="medium" label="Medium risk" /> : null}
          </div>
        ) : null}
      </div>
      <p className="sr-only">{journalWeekStripSummary(strip)}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Photos                                                              */
/* ------------------------------------------------------------------ */

function MosaicTile({
  photo,
  alt,
  className,
  onBroken,
}: Readonly<{ photo: JournalPhoto; alt: string; className?: string; onBroken: (url: string) => void }>) {
  const src = publicMediaUrl(photo.url);
  if (!src) return null;
  return (
    <div className={cn("relative min-h-0 min-w-0 overflow-hidden bg-surface-muted", className)}>
      <WatchedImg
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onBroken={() => onBroken(photo.url)}
        className="absolute inset-0 size-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      />
    </div>
  );
}

/**
 * Up to three real site photos, newest first: one large, the next two stacked
 * beside it. Nothing is ever written over them.
 */
function JournalPhotoMosaic({
  photos,
  title,
  onBroken,
}: Readonly<{ photos: JournalPhoto[]; title: string; onBroken: (url: string) => void }>) {
  const [lead, ...rest] = photos;
  if (!lead) return null;
  const side = rest.slice(0, 2);
  return (
    <div
      className={cn(
        "grid aspect-[16/9] w-full shrink-0 gap-0.5 overflow-hidden border-b border-border bg-white",
        side.length > 0 ? "grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : "grid-cols-1",
        side.length > 1 ? "grid-rows-2" : "grid-rows-1",
      )}
    >
      <MosaicTile
        photo={lead}
        alt={journalPhotoAlt(lead, title)}
        className={side.length > 1 ? "row-span-2" : undefined}
        onBroken={onBroken}
      />
      {side.map((photo) => (
        <MosaicTile key={photo.url} photo={photo} alt="" onBroken={onBroken} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Cards                                                               */
/* ------------------------------------------------------------------ */

/**
 * One journal as a timeline: real photos on top (when the journal has any), its
 * health, the week strip, the latest entry and who keeps it. `withMedia` says
 * some card in the grid has photos; a card without any then gets the quiet
 * missing-media surface from the second column up, so rows stay even, and stays
 * compact on a phone.
 */
function JournalCard({
  journal,
  photos,
  withMedia,
  onPhotoBroken,
}: Readonly<{
  journal: SiteJournalProject;
  photos: JournalPhoto[];
  withMedia: boolean;
  onPhotoBroken: (url: string) => void;
}>) {
  const place = [journal.city, journal.region].filter(Boolean).join(", ");
  const facts = [place, journal.projectType].filter(Boolean).join(" · ");
  const latest = journal.timelineEntries[0];
  const strip = journalWeekStrip(journal.timelineEntries);
  const activity = journalActivityAt(journal);
  const lead = journal.leadContributor;
  // "Journal owner" stands in for a profile that is not public: no name, no photo.
  const owner = lead.name && lead.name !== "Journal owner" ? lead : null;
  const notes = journal.activeDiscussionCount;
  const about = meaningfulSummary(journal.description);
  let media: ReactNode = null;
  if (photos.length > 0) {
    media = <JournalPhotoMosaic photos={photos} title={journal.title} onBroken={onPhotoBroken} />;
  } else if (withMedia) {
    media = (
      <div aria-hidden className="relative hidden aspect-[16/9] w-full shrink-0 border-b border-border sm:block">
        <MediaSurfaceFallback label={journal.title} />
      </div>
    );
  }
  return (
    <article className={DIRECTORY_CARD}>
      {media}
      <div className="flex min-w-0 flex-1 flex-col p-3.5 sm:p-4">
        <div className="relative z-[2] flex min-w-0 flex-wrap items-center gap-1.5">
          <HealthChip health={journal.health} />
          {journal.featured ? <Badge variant="brand">Featured</Badge> : null}
          <DemoBadge id={journal.id} />
        </div>
        <h2 className="mt-2.5 min-w-0 [text-wrap:pretty]">
          <Link
            href={siteJournalPath(journal.slug)}
            className={cn(
              DIRECTORY_CARD_LINK,
              "line-clamp-2 break-words text-base font-semibold leading-snug tracking-[-0.01em] text-foreground transition-colors duration-150 group-hover:text-brand motion-reduce:transition-none sm:text-[17px]",
            )}
          >
            {keepDashWithWord(journal.title)}
          </Link>
        </h2>
        {facts ? (
          <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[13px] leading-5 text-muted-foreground">
            {place ? <MapPin className="size-3.5 shrink-0" aria-hidden /> : null}
            <span className="truncate">{facts}</span>
          </p>
        ) : null}

        {strip ? <JournalTimelineStrip strip={strip} /> : null}

        <div className="mt-3.5 min-w-0 flex-1">
          {latest ? (
            <>
              <p className="type-micro">Latest · {entryTypeLabel(latest.entryType)}</p>
              <p className="mt-1 line-clamp-2 break-words text-sm font-semibold leading-snug text-foreground">{latest.title}</p>
              <p className="mt-1 line-clamp-2 break-words text-[13px] leading-5 text-text-secondary">{latest.content}</p>
            </>
          ) : (
            <>
              <p className="type-micro">No weekly entry yet</p>
              {about ? <p className="mt-1 line-clamp-3 break-words text-[13px] leading-5 text-text-secondary">{about}</p> : null}
            </>
          )}
        </div>

        <div className="mt-3.5 flex min-w-0 items-center gap-2 border-t border-border pt-3 text-[13px] leading-5 text-muted-foreground">
          {owner ? (
            <InitialsAvatar
              initials={initialsFromName(owner.name)}
              hue={hueFromId(owner.identityKey)}
              size={24}
              src={owner.avatarPath}
            />
          ) : null}
          <p className="min-w-0 flex-1 truncate">
            {owner ? <span className="font-medium text-text-secondary">{owner.name}</span> : null}
            {owner && activity ? <span aria-hidden> · </span> : null}
            {activity ? <JournalTime value={activity} prefix="Updated" /> : null}
          </p>
          {notes > 0 ? (
            <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
              <MessageSquareText className="size-3.5" aria-hidden />
              {formatCount(notes)}
              <span className="sr-only">{notes === 1 ? " field note" : " field notes"}</span>
            </span>
          ) : null}
          <ChevronRight
            className="size-4 shrink-0 transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-brand motion-reduce:transition-none"
            aria-hidden
          />
        </div>
      </div>
    </article>
  );
}

/** A machine-made sample journal inside the fold: one line of name, place and weeks, with its Demo label. */
function SampleJournalRow({ journal }: Readonly<{ journal: SiteJournalProject }>) {
  const strip = journalWeekStrip(journal.timelineEntries);
  const facts = [journal.city, journal.projectType].filter(Boolean).join(" · ");
  return (
    <li className="group relative flex min-h-14 min-w-0 items-center gap-3 rounded-lg px-3 py-2.5 transition-colors duration-150 ease-out hover:bg-[color-mix(in_srgb,var(--foreground)_3%,white)] has-[:focus-visible]:bg-[color-mix(in_srgb,var(--brand)_4%,white)] motion-reduce:transition-none">
      <div className="min-w-0 flex-1">
        <Link
          href={siteJournalPath(journal.slug)}
          className={cn(
            DIRECTORY_STRETCH,
            "block truncate rounded-sm text-sm font-medium text-foreground outline-none transition-colors duration-150 after:rounded-lg group-hover:text-brand motion-reduce:transition-none",
          )}
        >
          {keepDashWithWord(journal.title)}
        </Link>
        {facts || strip ? (
          <p className="mt-1 flex min-w-0 items-center gap-2 text-xs leading-4 text-muted-foreground">
            {facts ? <span className="min-w-0 truncate">{facts}</span> : null}
            {strip ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 tabular-nums">
                Week {strip.latestWeek}
                <WeekCells strip={strip} compact />
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
      <DemoBadge id={journal.id} className="relative z-[1]" />
      <ChevronRight
        className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-brand motion-reduce:transition-none"
        aria-hidden
      />
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* What a site journal is                                              */
/* ------------------------------------------------------------------ */

const ANATOMY = [
  { icon: CalendarDays, title: "One entry a week", body: "What changed on site: labour, materials and milestones." },
  { icon: Camera, title: "Photos from the ground", body: "Progress photos sit with the week they show." },
  { icon: Activity, title: "Risk, week by week", body: "Each entry carries a risk level, so delays show early." },
] as const;

/** Shown while no member journal is listed: what a journal holds, and how to start one. */
function JournalsExplainer({ hasSamples, startHref }: Readonly<{ hasSamples: boolean; startHref: string }>) {
  return (
    <section
      aria-labelledby="journals-explainer"
      className="rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-card)] sm:p-5"
    >
      <h2 id="journals-explainer" className="type-card text-foreground">
        No member has published a site journal yet
      </h2>
      <p className="mt-1 max-w-2xl text-sm leading-6 text-text-secondary">
        A site journal is a weekly record of one site, kept by the people building it.
        {hasSamples ? " The samples below show how one reads." : ""}
      </p>
      <ul className="mt-4 grid gap-3.5 sm:grid-cols-3 sm:gap-5">
        {ANATOMY.map(({ icon: Icon, title, body }) => (
          <li key={title} className="flex min-w-0 gap-3 sm:flex-col sm:gap-2.5">
            <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-brand">
              <Icon className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-foreground">{title}</span>
              <span className="mt-0.5 block text-[13px] leading-5 text-text-secondary">{body}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-col gap-1 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:pt-3.5">
        <p className="text-xs leading-5 text-muted-foreground">
          Operators review each journal before it is listed. IDENTITI does not verify the work a journal describes.
        </p>
        <Link href={startHref} className={cn(DIRECTORY_TEXT_LINK, "shrink-0")}>
          Start a site journal
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

/** Page head of the journals directory. Also shown alone when the list cannot be loaded. */
export function JournalsMasthead({
  summary,
  startHref,
  startLabel,
  showPlus,
  startTone = "primary",
}: Readonly<{
  summary?: string | null;
  startHref?: string;
  startLabel?: string;
  showPlus?: boolean;
  /** "quiet" (an outline) for a signed-out visitor, whose first job here is reading. */
  startTone?: "primary" | "quiet";
}>) {
  return (
    <header className="mb-5 flex flex-col gap-4 border-b border-border pb-5 sm:mb-6 sm:flex-row sm:items-end sm:justify-between sm:gap-8 sm:pb-6">
      <div className="min-w-0">
        <p className={MASTHEAD_EYEBROW}>Site journals</p>
        <h1 className={cn(MASTHEAD_TITLE, "mt-1.5")}>Progress, week by week</h1>
        <p className={MASTHEAD_BODY}>
          Weekly progress records kept by the people building the site: what changed, photos from the ground and where
          the risk is. Each is the builder&rsquo;s own account, not a verified project.
        </p>
        {summary ? <p className="mt-2 text-[13px] tabular-nums text-muted-foreground">{summary}</p> : null}
      </div>
      {startHref && startLabel ? (
        <Link
          href={startHref}
          className={cn(startTone === "quiet" ? DIRECTORY_CTA_QUIET : DIRECTORY_CTA, "shrink-0 self-start sm:self-auto")}
        >
          {showPlus ? <Plus aria-hidden /> : null}
          {startLabel}
        </Link>
      ) : null}
    </header>
  );
}

export function JournalsFeedView({
  journals,
  samples = [],
  cities,
  types,
  pulse,
  signedIn,
  filters,
  mine,
}: Readonly<{
  /** Live and curated journals, in the order to show them. */
  journals: SiteJournalProject[];
  /**
   * Machine-made sample journals (see src/lib/domain/sample-records.ts), folded
   * under the list. Empty when the "discovery-sample-fold" switch is off: the
   * samples then come in `journals`, inline as before.
   */
  samples?: SiteJournalProject[];
  cities: string[];
  types: string[];
  /** Statistics over live journals only, for the masthead. Null when unknown: no line is shown. */
  pulse: JournalPulse | null;
  signedIn: boolean;
  filters: Filters;
  /** The signed-in member's own journals and invitations (rendered on the server). */
  mine?: ReactNode;
}>) {
  const urlQuery = filters.q?.trim() ?? "";
  const risk = filters.risk === "stable" || filters.risk === "watch" || filters.risk === "risk" ? filters.risk : undefined;
  const filtered = Boolean(urlQuery || filters.city || filters.projectType || risk);
  const startHref = startJournalHref(signedIn);

  // A photo that fails to load is dropped and the next one moves up; a card whose
  // photos all fail counts as having none, so no empty frame is ever left behind.
  const [brokenPhotos, setBrokenPhotos] = useState<ReadonlySet<string>>(() => new Set());
  const markBroken = useCallback((url: string) => {
    setBrokenPhotos((current) => (current.has(url) ? current : new Set(current).add(url)));
  }, []);
  const cards = journals.map((journal) => ({
    journal,
    photos: journalPhotos(journal)
      .filter((photo) => !brokenPhotos.has(photo.url) && Boolean(publicMediaUrl(photo.url)))
      .slice(0, 3),
  }));
  const withMedia = cards.some((card) => card.photos.length > 0);

  let list: ReactNode;
  if (journals.length > 0) {
    list = (
      <>
        <p className="mb-3 text-[13px] tabular-nums text-muted-foreground" aria-live="polite">
          {filtered
            ? `${count(journals.length, "journal", "journals")} ${journals.length === 1 ? "matches" : "match"}`
            : `${count(journals.length, "journal", "journals")}, most recently updated first`}
        </p>
        <ul aria-label="Site journals" className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-4">
          {cards.map(({ journal, photos }) => (
            <li key={journal.id} className="min-w-0">
              <JournalCard journal={journal} photos={photos} withMedia={withMedia} onPhotoBroken={markBroken} />
            </li>
          ))}
        </ul>
      </>
    );
  } else if (!filtered) {
    list = <JournalsExplainer hasSamples={samples.length > 0} startHref={startHref} />;
  } else if (samples.length > 0) {
    list = (
      <p
        className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border bg-white px-4 py-3 text-sm leading-6 text-text-secondary"
        role="status"
      >
        No live journal matches these filters. Matching samples are below.
        <Link href={SITE_JOURNALS_PATH} className={DIRECTORY_TEXT_LINK}>
          Show all journals
        </Link>
      </p>
    );
  } else {
    list = (
      <EmptyState
        title="No journals match"
        body="Try another city, project type or health state, or clear the filters to see every published journal."
        action={
          <Button asChild variant="outline" size="touch">
            <Link href={SITE_JOURNALS_PATH}>Show all journals</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="min-w-0">
      <JournalsMasthead
        summary={journalPulseLine(pulse)}
        startHref={startHref}
        startLabel="Start a site journal"
        startTone={signedIn ? "primary" : "quiet"}
        showPlus={signedIn}
      />

      {mine}

      <DirectoryToolbar
        path={SITE_JOURNALS_PATH}
        label="Filter site journals"
        className="mb-4"
        search={{
          id: "journal-q",
          name: "q",
          label: "Search journals by title or city",
          value: urlQuery,
          placeholder: "Search title or city",
        }}
        selects={[
          {
            id: "journal-city",
            name: "city",
            label: "City",
            value: filters.city,
            anyLabel: "All cities",
            options: cities.map((city) => [city, city] as const),
          },
          {
            id: "journal-type",
            name: "projectType",
            label: "Project type",
            value: filters.projectType,
            anyLabel: "All project types",
            options: types.map((type) => [type, type] as const),
          },
          { name: "risk", label: "Site health", value: risk, anyLabel: "Any site health", options: HEALTH_FILTERS },
        ]}
      />

      {list}

      <SampleFold
        count={samples.length}
        noun="site journal"
        title="Sample journals"
        defaultOpen={journals.length === 0}
        className={journals.length > 0 ? "mt-6 sm:mt-8" : "mt-4"}
        contentClassName="p-1.5 sm:p-2"
      >
        <ul aria-label="Sample site journals" className="grid gap-0.5 sm:grid-cols-2 sm:gap-x-2">
          {samples.map((journal) => (
            <SampleJournalRow key={journal.id} journal={journal} />
          ))}
        </ul>
      </SampleFold>
    </div>
  );
}
