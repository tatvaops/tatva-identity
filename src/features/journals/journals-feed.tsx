"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { PhotoFrame } from "@/components/identity/media-photo";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { DIRECTORY_STRETCH } from "@/components/cards/directory-list";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";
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
  "h-10 w-full min-w-0 rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring";

function JournalRow({ journal }: Readonly<{ journal: SiteJournalProject }>) {
  const place = [journal.city, journal.region].filter(Boolean).join(", ");
  const facts = [place || null, journal.projectType, `Week ${journal.timeline.week}`].filter(
    (item): item is string => Boolean(item),
  );
  return (
    <article className="group relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-[var(--shadow-card)] transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-[var(--shadow-md)]">
      {journal.mediaCover ? (
        <PhotoFrame src={journal.mediaCover} alt="" className="aspect-[16/9] w-full" />
      ) : (
        <div className="flex items-center justify-between border-b border-border bg-surface-muted px-3.5 py-2.5 sm:px-4">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-brand">{journal.city || "Site"}</span>
          <span className="text-xs text-muted-foreground">{journal.projectType || "Journal"}</span>
        </div>
      )}
      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <HealthChip health={journal.health} />
          <DemoBadge id={journal.id} />
          {journal.featured ? (
            <span className="rounded-sm border border-border bg-surface-muted px-1.5 py-0.5 text-[11px] font-medium text-foreground">
              Featured
            </span>
          ) : null}
        </div>
        <h2 className="min-w-0">
          <Link
            href={siteJournalPath(journal.slug)}
            className={cn(DIRECTORY_STRETCH, "line-clamp-2 font-display text-lg font-medium leading-tight text-foreground group-hover:text-brand")}
          >
            {journal.title}
          </Link>
        </h2>
        <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{facts.join(" · ")}</p>
        <p className="mt-2 line-clamp-2 text-sm leading-6 text-text-secondary">
          {journal.updatePreview || "No weekly entry yet."}
        </p>
      </div>
    </article>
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
  unavailable = false,
}: Readonly<{
  journals: SiteJournalProject[];
  cities: string[];
  types: string[];
  pulse: { published: number; watch: number; risk: number; cities: number };
  signedIn: boolean;
  filters: { q?: string; city?: string; projectType?: string; risk?: string };
  /** The signed-in member's own journals and invitations (rendered on the server). */
  mine?: React.ReactNode;
  unavailable?: boolean;
}>) {
  const router = useRouter();
  const filtered = Boolean(
    filters.q?.trim() || filters.city || filters.projectType || (filters.risk && filters.risk !== "all"),
  );
  const startHref = signedIn
    ? NEW_SITE_JOURNAL_PATH
    : `/auth/sign-in?next=${encodeURIComponent(NEW_SITE_JOURNAL_PATH)}`;
  const startLabel = signedIn ? "Start a journal" : "Sign in to start";
  const mastheadAction = (
    <Button asChild variant={signedIn ? "default" : "outline"}>
      <Link href={startHref}>{startLabel}</Link>
    </Button>
  );
  const startAction = (
    <Button asChild className="h-11 sm:h-9">
      <Link href={startHref}>{startLabel}</Link>
    </Button>
  );
  return (
    <div className="min-w-0">
      <DirectoryMasthead
        micro="Site journals"
        title="Live execution diaries"
        body="Weekly field notes for procurement, labour, milestones and risk. A site timeline, separate from a verified project."
      >
        {mastheadAction}
      </DirectoryMasthead>

      {mine}

      {pulse.published > 0 ? (
        <dl className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:mb-5 sm:grid-cols-4">
          {(
            [
              ["Published", pulse.published],
              ["Procurement watch", pulse.watch],
              ["Delay risk", pulse.risk],
              ["Cities", pulse.cities],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="min-w-0 bg-white px-3 py-2.5 sm:px-3.5 sm:py-3">
              <dt className="type-micro truncate">{label}</dt>
              <dd className="mt-0.5 text-lg font-semibold tracking-tight tabular-nums text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <form
        role="search"
        aria-label="Filter site journals"
        className="mb-4 flex flex-col gap-3 rounded-2xl border border-border bg-white p-3 shadow-[var(--shadow-xs)] sm:mb-5 sm:p-3.5 lg:flex-row lg:items-end lg:gap-2.5"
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
        <div className="min-w-0 flex-1">
          <label htmlFor="journal-q" className="mb-1 block text-xs font-medium text-text-secondary">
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
        <div className="grid min-w-0 grid-cols-2 gap-2.5 sm:grid-cols-3 lg:contents">
          <div className="min-w-0 lg:w-[9.5rem]">
            <label htmlFor="journal-city" className="mb-1 block text-xs font-medium text-text-secondary">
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
          <div className="min-w-0 lg:w-[10.5rem]">
            <label htmlFor="journal-type" className="mb-1 block text-xs font-medium text-text-secondary">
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
          <div className="col-span-2 min-w-0 sm:col-span-1 lg:w-[10.5rem]">
            <label htmlFor="journal-risk" className="mb-1 block text-xs font-medium text-text-secondary">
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
        <Button type="submit" className="h-10 w-full shrink-0 px-5 sm:w-auto">
          Filter
        </Button>
      </form>

      {filtered ? (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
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

      {unavailable ? (
        <EmptyState
          title="Site journals could not be loaded"
          body="The directory is unavailable right now. Try again in a moment."
          action={
            <Button asChild variant="outline" className="h-11 sm:h-9">
              <Link href={SITE_JOURNALS_PATH}>Reload journals</Link>
            </Button>
          }
        />
      ) : journals.length === 0 ? (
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
        <ul aria-label="Published site journals" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {journals.map((journal) => (
            <li key={journal.id} className="min-w-0">
              <JournalRow journal={journal} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
