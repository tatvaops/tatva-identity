"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { MapPin, NotebookPen, Search } from "lucide-react";
import { PhotoFrame } from "@/components/identity/media-photo";
import { DemoBadge } from "@/components/identity/demo-badge";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SiteJournalProject } from "@/lib/domain/site-journal";
import { NEW_SITE_JOURNAL_PATH, SITE_JOURNALS_PATH, siteJournalPath } from "@/lib/domain/site-journal-routes";

const HEALTH_COPY: Record<SiteJournalProject["health"], { label: string; dot: string; text: string; chip: string }> = {
  stable: { label: "Stable", dot: "bg-success", text: "text-success", chip: "border-success/25 bg-success/5" },
  watch: { label: "Procurement watch", dot: "bg-warning", text: "text-warning", chip: "border-warning/25 bg-warning/5" },
  risk: { label: "Delay risk", dot: "bg-destructive", text: "text-destructive", chip: "border-destructive/25 bg-destructive/5" },
};

export function HealthChip({ health, className }: Readonly<{ health: SiteJournalProject["health"]; className?: string }>) {
  const copy = HEALTH_COPY[health];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm border px-1.5 py-0.5 text-[11px] font-semibold",
        copy.chip,
        copy.text,
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", copy.dot)} aria-hidden />
      {copy.label}
    </span>
  );
}

const CONTROL =
  "h-11 w-full min-w-0 rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring sm:h-10";

export function JournalCard({ journal }: Readonly<{ journal: SiteJournalProject }>) {
  const place = [journal.city, journal.region].filter(Boolean).join(", ");
  return (
    <Link
      href={siteJournalPath(journal.slug)}
      className="group block h-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <article className="flex h-full flex-col overflow-hidden rounded-lg border border-border bg-white transition-colors group-hover:border-border-strong">
        <div className="media-hover relative">
          <PhotoFrame src={journal.mediaCover || null} alt={journal.title} className="aspect-[16/9] w-full" />
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-sm bg-white/95 px-1.5 py-0.5 text-[11px] font-semibold text-foreground shadow-[var(--shadow-sm)]">
            <NotebookPen className="size-3" aria-hidden />
            Execution diary
          </span>
        </div>
        <div className="flex flex-1 flex-col p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <HealthChip health={journal.health} />
            <DemoBadge id={journal.id} />
            {journal.featured ? (
              <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-brand">Featured</span>
            ) : null}
          </div>
          <h2 className="type-card mt-2.5 line-clamp-2 break-words text-foreground group-hover:text-brand sm:mt-3">{journal.title}</h2>
          <p className="mt-1 flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">
              {place || "Location not set"}
              {journal.projectType ? ` · ${journal.projectType}` : ""}
            </span>
          </p>
          <p className="mt-2.5 line-clamp-3 text-sm leading-6 text-text-secondary sm:mt-3">
            {journal.updatePreview || "No weekly entry yet."}
          </p>
          <div className="mt-auto pt-3 sm:pt-3.5">
            <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5 text-xs text-muted-foreground sm:pt-3">
              <span className="font-medium text-foreground">Week {journal.timeline.week}</span>
              {journal.budgetRange ? <span className="truncate">{journal.budgetRange}</span> : null}
            </div>
          </div>
        </div>
      </article>
    </Link>
  );
}

export function JournalsFeedView({
  journals,
  cities,
  types,
  pulse,
  signedIn,
  filters,
  mine,
}: Readonly<{
  journals: SiteJournalProject[];
  cities: string[];
  types: string[];
  pulse: { published: number; watch: number; risk: number; cities: number };
  signedIn: boolean;
  filters: { q?: string; city?: string; projectType?: string; risk?: string };
  /** The signed-in member's own journals and invitations (rendered on the server). */
  mine?: React.ReactNode;
}>) {
  const router = useRouter();
  const filtered = Boolean(
    filters.q?.trim() || filters.city || filters.projectType || (filters.risk && filters.risk !== "all"),
  );
  const startAction = signedIn ? (
    <Button asChild className="h-11 sm:h-9">
      <Link href={NEW_SITE_JOURNAL_PATH}>Start a journal</Link>
    </Button>
  ) : (
    <Button asChild variant="outline" className="h-11 sm:h-9">
      <Link href={`/auth/sign-in?next=${encodeURIComponent(NEW_SITE_JOURNAL_PATH)}`}>Sign in to start</Link>
    </Button>
  );
  return (
    <div className="min-w-0">
      <section className="passport-directory-hero relative -mx-3 mb-5 overflow-hidden px-4 py-6 text-white motion-safe:animate-in motion-safe:fade-in motion-safe:duration-700 sm:-mx-6 sm:mb-5 sm:px-7 sm:py-8">
        <p className="font-display text-[13px] font-semibold tracking-[0.18em] text-white/75">Tatva IDENTITI</p>
        <p className="type-micro mt-1.5 text-white/55">Site journals</p>
        <h1 className="type-display mt-2 max-w-2xl text-[1.65rem] text-white sm:mt-2.5 sm:text-[2.05rem]">Live execution diaries</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-white/72 sm:mt-2.5 sm:text-[15px] sm:leading-7">
          Weekly field notes for procurement, labour, milestones and risk — a site timeline, not a verified project
          record. Does not hire, quote, or score sites.
        </p>
        <div className="mt-3.5 sm:mt-4">{startAction}</div>
      </section>

      {mine}

      {pulse.published > 0 ? (
        <dl className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:mb-6 sm:grid-cols-4">
          {(
            [
              ["Published", pulse.published],
              ["Procurement watch", pulse.watch],
              ["Delay risk", pulse.risk],
              ["Cities", pulse.cities],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="min-w-0 bg-white px-3.5 py-3 sm:px-4 sm:py-3.5">
              <dt className="type-micro truncate">{label}</dt>
              <dd className="mt-1 text-lg font-semibold tracking-tight tabular-nums text-foreground sm:text-xl">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <form
        role="search"
        aria-label="Filter site journals"
        className="mb-5 grid gap-3 rounded-lg border border-border bg-white p-3 sm:mb-5 sm:p-3.5 md:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto] md:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const next = new URLSearchParams();
          for (const key of ["q", "city", "projectType", "risk"] as const) {
            const raw = form.get(key);
            const value = typeof raw === "string" ? raw.trim() : "";
            if (value && value !== "all") next.set(key, value);
          }
          const query = next.toString();
          router.push(query ? `${SITE_JOURNALS_PATH}?${query}` : SITE_JOURNALS_PATH);
        }}
      >
        <div className="min-w-0">
          <label htmlFor="journal-q" className="mb-1.5 block text-xs font-medium text-text-secondary">
            Search
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              id="journal-q"
              name="q"
              type="search"
              defaultValue={filters.q ?? ""}
              placeholder="Title or city"
              className={cn(CONTROL, "pl-9")}
            />
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-3 md:contents">
          <div className="min-w-0">
            <label htmlFor="journal-city" className="mb-1.5 block text-xs font-medium text-text-secondary">
              City
            </label>
            <select id="journal-city" name="city" defaultValue={filters.city ?? ""} className={CONTROL}>
              <option value="">All cities</option>
              {cities.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor="journal-type" className="mb-1.5 block text-xs font-medium text-text-secondary">
              Project type
            </label>
            <select id="journal-type" name="projectType" defaultValue={filters.projectType ?? ""} className={CONTROL}>
              <option value="">All types</option>
              {types.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-2 min-w-0 md:col-span-1">
            <label htmlFor="journal-risk" className="mb-1.5 block text-xs font-medium text-text-secondary">
              Health
            </label>
            <select id="journal-risk" name="risk" defaultValue={filters.risk ?? "all"} className={CONTROL}>
              <option value="all">All health</option>
              <option value="stable">Stable</option>
              <option value="watch">Procurement watch</option>
              <option value="risk">Delay risk</option>
            </select>
          </div>
        </div>
        <Button type="submit" className="h-11 w-full md:h-10 md:w-auto md:px-5">
          Filter
        </Button>
      </form>

      {filtered ? (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <p className="text-text-secondary">
            {journals.length} {journals.length === 1 ? "journal matches" : "journals match"} these filters
          </p>
          <Link
            href={SITE_JOURNALS_PATH}
            className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
          >
            Clear filters
          </Link>
        </div>
      ) : null}

      {journals.length === 0 ? (
        filtered ? (
          <EmptyState
            title="No journals match"
            body="Try another city, type, or health status — or clear filters to see every published diary."
            action={
              <Button asChild variant="outline" className="h-11 sm:h-9">
                <Link href={SITE_JOURNALS_PATH}>Show all journals</Link>
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="No published journals yet"
            body="Weekly execution diaries from live sites appear here once owners draft entries and operators publish them."
            action={startAction}
          />
        )
      ) : (
        <ul className="directory-list relative space-y-0 border-0 bg-transparent">
          {journals.map((journal, index) => (
            <li key={journal.id} className="relative min-w-0 border-0 pl-0 lg:pl-10">
              <span
                className="absolute top-8 hidden h-[calc(100%+1rem)] w-px bg-border lg:left-[15px] lg:block"
                aria-hidden
              />
              <span
                className="absolute top-8 hidden size-[9px] -translate-x-1/2 rounded-full border-2 border-brand bg-white lg:left-[15px] lg:block"
                aria-hidden
              />
              <div className={cn("pb-5 lg:pb-6", index === 0 && "lg:pt-0")}>
                <JournalCard journal={journal} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
