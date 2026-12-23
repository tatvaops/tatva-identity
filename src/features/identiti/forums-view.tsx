import Link from "next/link";
import { ArrowUpRight, ChevronRight, MessageSquarePlus, MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import { SampleFold } from "@/components/states/sample-fold";
import { existingThreadUrl, vantageForumsOrigin, type ForumEntityType } from "@/lib/domain/forum";
import { liveCountLead, meaningfulSummary } from "@/features/identiti/directory-shared";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";
import { FOCUS_RING, OrgMark, PillNav, SURFACE, SURFACE_HOVER, SectionHead } from "@/features/search/utility-kit";
import { DirectoryToolbar } from "@/features/identiti/directory-kit";
import { formatCount } from "@/lib/domain/count-line";
import { isDemoRecordId } from "@/lib/domain/demo";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { partitionSamples } from "@/lib/domain/sample-records";
import { cn } from "@/lib/utils";
import type { IdentitiBrand } from "@/lib/data/identiti";

type ForumRow = {
  entity_type: string;
  entity_id: string;
  thread_slug: string | null;
  canonical_url: string | null;
  status: string;
};

export type ForumKindFilter = "all" | "service_brand" | "product_brand" | "product" | "live";

const KIND_LABEL: Record<ForumEntityType, string> = {
  service_brand: "Service brand",
  product_brand: "Product brand",
  product: "Product",
};

type Entry = {
  id: string;
  entityType: ForumEntityType;
  name: string;
  detail: string | null;
  logo: string | null;
  /** Organisation id used for the demonstration label on product rows. */
  demoId: string;
  publicHref: string | null;
  status: string | null;
  threadSlug: string | null;
  mapped: boolean;
};

/**
 * Entries with an open thread, and entries whose thread was requested but is
 * not linked (pending or failed). Entries with neither are left out: they go
 * to the "Start a discussion" picker.
 */
export function splitThreads<T extends { mapped: boolean; status: string | null }>(
  entries: ReadonlyArray<T>,
): { live: T[]; settingUp: T[] } {
  const live: T[] = [];
  const settingUp: T[] = [];
  for (const entry of entries) {
    if (entry.mapped) live.push(entry);
    else if (entry.status) settingUp.push(entry);
  }
  return { live, settingUp };
}

/** What the forum lists, for counts: "1 brand or product", "12 brands and products". */
const FORUM_NOUN = { one: "brand or product", other: "brands and products" } as const;

/** The hub's lead, used in the masthead and on its error page. */
export const FORUM_LEAD = "Questions about quality, pricing, timelines and after-sales, held in the open on Vantage Forums.";

/**
 * Where the masthead's "Start a discussion" leads, or null when there is
 * nothing left to start: every brand and product already has a thread or one
 * being set up, so no picker exists anywhere. The anchor is on this page only
 * when the current view lists a pickable entry; otherwise the unfiltered hub
 * holds the picker.
 */
export function startDiscussionHref(
  entries: ReadonlyArray<{ mapped: boolean; status: string | null }>,
  pickableHere: number,
): string | null {
  const pickable = entries.filter((entry) => !entry.mapped && !entry.status);
  if (pickable.length === 0) return null;
  return pickableHere > 0 ? "#forum-pick" : "/forums#forum-pick";
}

/**
 * The masthead's live numbers: the brands and products listed, and how many
 * have a thread. Demonstration entries never count as live: the lead names
 * them apart ("1 brand or product, plus 10 Demo brands and products."), so it
 * agrees with the filter pills, which count every entry. A hub that lists only
 * demonstration entries says so instead of a number. While new discussions
 * are switched off, it never invites a first question.
 */
export function forumMastheadLines(
  entries: ReadonlyArray<{ demoId: string; mapped: boolean }>,
  discussLive = true,
): {
  count: string | null;
  threads: string | null;
} {
  const live = entries.filter((entry) => !isDemoRecordId(entry.demoId));
  const count = liveCountLead(live.length, FORUM_NOUN, entries.length > live.length, entries.length - live.length);
  if (live.length === 0) return { count, threads: null };
  const mapped = live.filter((entry) => entry.mapped).length;
  if (mapped === 0) {
    return { count, threads: discussLive ? "No thread is live yet, so the first question can be yours." : "No thread is live yet." };
  }
  return { count, threads: `${formatCount(mapped)} ${mapped === 1 ? "has" : "have"} a thread so far.` };
}

function hostOf(origin: string) {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
}

export function ForumsHubView({
  brands,
  products,
  links,
  signedIn,
  discussLive = true,
  vantageOrigin,
  query = "",
  kind = "all",
  foldSamples = false,
}: Readonly<{
  brands: IdentitiBrand[];
  products: { id: string; slug: string; name: string; organisation_id: string }[];
  links: ForumRow[];
  signedIn: boolean;
  /** False when IDENTITI_FORUM_PRIVATE_KEY is missing: never invent live threads. */
  discussLive?: boolean;
  vantageOrigin?: string;
  /** Operator diagnostics. Accepted for compatibility; not shown on the public page. */
  hubApiLive?: boolean;
  writeTokenSet?: boolean;
  /** Name filter from the toolbar. */
  query?: string;
  kind?: ForumKindFilter;
  /**
   * The discovery-sample-fold switch. On: machine-made sample brands and their
   * products leave the "Start a discussion" picker for one "Sample listings"
   * band under it. Off: the picker lists every entry, as before.
   */
  foldSamples?: boolean;
}>) {
  const byEntity = new Map(links.map((row) => [`${row.entity_type}:${row.entity_id}`, row]));
  const origin = vantageOrigin || vantageForumsOrigin();

  function threadFor(entityType: ForumEntityType, entityId: string, brandId: string | null, productId: string | null) {
    const link = byEntity.get(`${entityType}:${entityId}`);
    const url = existingThreadUrl(
      link
        ? {
            entityType,
            entityId,
            brandId,
            productId,
            forumHubId: null,
            forumThreadId: null,
            threadSlug: link.thread_slug,
            canonicalUrl: link.canonical_url,
            status: (link.status as "pending" | "active" | "failed") ?? "pending",
          }
        : null,
      origin,
    );
    return { link, mapped: Boolean(url) };
  }

  const brandEntries: Entry[] = brands.map((brand) => {
    const entityType: ForumEntityType = brand.passportKind === "product_brand" ? "product_brand" : "service_brand";
    const { link, mapped } = threadFor(entityType, brand.id, brand.id, null);
    return {
      id: brand.id,
      entityType,
      name: brand.name,
      // Seed taglines on demonstration brands say nothing; fall back to the city.
      detail: meaningfulSummary(brand.tagline, brand.city),
      logo: brand.logoPath,
      demoId: brand.id,
      publicHref: brandPublicHref(brand.passportKind, brand.slug),
      status: link?.status ?? null,
      threadSlug: link?.thread_slug ?? null,
      mapped,
    };
  });
  const productEntries: Entry[] = products.map((product) => {
    const brand = brands.find((row) => row.id === product.organisation_id);
    const { link, mapped } = threadFor("product", product.id, brand?.id ?? product.organisation_id, product.id);
    return {
      id: product.id,
      entityType: "product",
      name: product.name,
      detail: brand?.name ?? null,
      logo: brand?.logoPath ?? null,
      demoId: product.organisation_id,
      publicHref: brand ? brandPublicHref(brand.passportKind, brand.slug) : null,
      status: link?.status ?? null,
      threadSlug: link?.thread_slug ?? null,
      mapped,
    };
  });
  const entries = [...brandEntries, ...productEntries];

  const lines = forumMastheadLines(entries, discussLive);
  const needle = query.trim().toLowerCase();
  const named = needle
    ? entries.filter((entry) => `${entry.name} ${entry.detail ?? ""}`.toLowerCase().includes(needle))
    : entries;
  const countOf = (filter: ForumKindFilter) =>
    filter === "all"
      ? named.length
      : filter === "live"
        ? named.filter((entry) => entry.mapped).length
        : named.filter((entry) => entry.entityType === filter).length;
  const visible =
    kind === "all" ? named : kind === "live" ? named.filter((entry) => entry.mapped) : named.filter((entry) => entry.entityType === kind);

  /**
   * Entries with a thread lead the page as "Discussions". Entries whose thread
   * is requested but not linked yet are listed apart, so the page never counts
   * a discussion nobody can open.
   */
  const { live, settingUp } = splitThreads(visible);
  const rest = kind === "live" ? [] : visible.filter((entry) => !entry.mapped && !entry.status);
  // Live and curated entries make the picker; sample filler folds under it while the switch is on.
  const pick = partitionSamples(rest, { enabled: foldSamples, candidate: (entry: (typeof rest)[number]) => ({ id: entry.demoId, name: entry.name }) });
  const restGroups = (["service_brand", "product_brand", "product"] as const)
    .map((type) => ({ type, rows: pick.primary.filter((entry) => entry.entityType === type) }))
    .filter((group) => group.rows.length > 0);
  const startHref = discussLive ? startDiscussionHref(entries, rest.length) : null;
  const startFor = (entry: Entry) => {
    const path = `/forum/new/${entry.entityType}/${entry.id}`;
    return signedIn ? path : `/auth/sign-in?next=${path}`;
  };

  const hrefFor = (filter: ForumKindFilter) => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (filter !== "all") params.set("kind", filter);
    const text = params.toString();
    return text ? `/forums?${text}` : "/forums";
  };
  const pillSpecs: ReadonlyArray<readonly [ForumKindFilter, string]> = [
    ["all", "All"],
    ["live", "With a thread"],
    ["service_brand", "Service brands"],
    ["product_brand", "Product brands"],
    ["product", "Products"],
  ];
  const pills = pillSpecs
    .filter(([value]) => value === "all" || value === kind || countOf(value) > 0)
    .map(([value, label]) => ({ href: hrefFor(value), label, count: countOf(value), active: kind === value }));
  const filtered = Boolean(needle) || kind !== "all";

  return (
    <div className="min-w-0 pb-4">
      <DirectoryMasthead
        micro="Brand forum"
        title="Ask before you hire or buy"
        count={lines.count}
        body={lines.threads ? `${FORUM_LEAD} ${lines.threads}` : FORUM_LEAD}
        actionTone="quiet"
        rule={false}
      >
        {startHref ? (
          <Button asChild className="h-11 px-5 font-semibold sm:h-10">
            <a href={startHref}>
              <MessagesSquare aria-hidden />
              Start a discussion
            </a>
          </Button>
        ) : null}
      </DirectoryMasthead>

      {!discussLive ? (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950" role="status">
          <p className="font-semibold">New questions cannot be started here right now.</p>
          <p className="mt-0.5 text-amber-900">
            Brands and products that already have a thread still open on Vantage Forums, where IDENTITI discussions are held.
          </p>
        </div>
      ) : null}

      {entries.length === 0 ? (
        <EmptyState
          title="No brands to discuss yet"
          body="A brand or product appears here when it is published. A thread is linked only when one exists on Vantage Forums."
          action={
            <Link
              href="/service-brands"
              className={cn("inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0", FOCUS_RING)}
            >
              Browse service brands
            </Link>
          }
        />
      ) : (
        <>
          <DirectoryToolbar
            path="/forums"
            label="Find a brand or product"
            search={{ name: "q", label: "Search brands and products", value: query.trim(), placeholder: "Search brands and products" }}
            hidden={{ kind: kind === "all" ? undefined : kind }}
            clearHref="/forums"
            extraPills={
              kind === "all"
                ? []
                : [{ label: "Show", value: pillSpecs.find(([value]) => value === kind)?.[1] ?? kind, href: hrefFor("all") }]
            }
          />
          <PillNav items={pills} label="Filter discussions" className="mt-3" />
          <div className="mb-4 mt-3 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 empty:mt-0" aria-live="polite">
            {filtered ? (
              <p className="text-[13px] tabular-nums text-muted-foreground">
                Showing {visible.length} of {entries.length}
              </p>
            ) : null}
          </div>

          {visible.length === 0 ? (
            <EmptyState
              title="No brand or product matches"
              body={
                kind === "live"
                  ? "Nothing in this view has a thread on Vantage Forums yet. Any brand can have one started from the full list."
                  : "Try a shorter name, or clear the filters to see every brand and product."
              }
              action={
                <Link
                  href="/forums"
                  className={cn("inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0", FOCUS_RING)}
                >
                  Show everything
                </Link>
              }
            />
          ) : (
            <div className="space-y-7">
              {(
                [
                  ["forum-active", "Discussions", live],
                  ["forum-setting-up", "Threads being set up", settingUp],
                ] as const
              ).map(([id, heading, rows]) =>
                rows.length > 0 ? (
                  <section key={id} aria-labelledby={id} className="min-w-0">
                    <SectionHead id={id} title={heading} count={rows.length} />
                    <ul className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">
                      {rows.map((entry) => (
                        <li key={`${entry.entityType}:${entry.id}`} className="min-w-0">
                          <ForumCard entry={entry} startHref={startFor(entry)} discussLive={discussLive} />
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null,
              )}

              {rest.length > 0 ? (
                <section id="forum-pick" aria-labelledby="forum-pick-title" className="min-w-0 scroll-mt-24">
                  <div className="mb-2.5 min-w-0">
                    <h2 id="forum-pick-title" className="text-lg font-semibold tracking-[-0.015em] text-foreground">
                      {discussLive ? "Start a discussion" : "No thread yet"}
                      {pick.primary.length > 0 ? (
                        <span className="ml-2 text-[13px] font-normal tabular-nums text-muted-foreground">{pick.primary.length}</span>
                      ) : null}
                    </h2>
                    <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">
                      {discussLive
                        ? `Pick a brand or product. You write the first post on ${hostOf(origin)}${signedIn ? "" : " after signing in"}.`
                        : "These have no thread yet. Each name opens its public page."}
                    </p>
                  </div>
                  {restGroups.length > 0 ? (
                    <div className="space-y-4">
                      {restGroups.map((group) => (
                        <div key={group.type} className="min-w-0">
                          {restGroups.length > 1 ? (
                            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                              {GROUP_LABEL[group.type]} <span className="tabular-nums">· {group.rows.length}</span>
                            </h3>
                          ) : null}
                          <div className={cn(SURFACE, "overflow-hidden")}>
                            <PickGrid
                              label={GROUP_LABEL[group.type]}
                              rows={group.rows.map((entry) => ({ entry, href: discussLive ? startFor(entry) : entry.publicHref }))}
                              discussLive={discussLive}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {pick.samples.length > 0 ? (
                    <SampleFold
                      count={pick.samples.length}
                      noun={FORUM_NOUN}
                      defaultOpen={pick.primary.length === 0}
                      className={pick.primary.length > 0 ? "mt-4" : undefined}
                      contentClassName="overflow-hidden rounded-b-xl p-0 sm:p-0"
                    >
                      <PickGrid
                        label="Sample brands and products"
                        rows={pick.samples.map((entry) => ({ entry, href: discussLive ? startFor(entry) : entry.publicHref }))}
                        discussLive={discussLive}
                      />
                    </SampleFold>
                  ) : null}
                </section>
              ) : null}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const GROUP_LABEL: Record<ForumEntityType, string> = {
  service_brand: "Service brands",
  product_brand: "Product brands",
  product: "Products",
};

/** One grid of picker rows, hairlines between cells. */
function PickGrid({
  rows,
  label,
  discussLive,
}: Readonly<{ rows: ReadonlyArray<{ entry: Entry; href: string | null }>; label: string; discussLive: boolean }>) {
  return (
    <ul aria-label={label} className="-mb-px -mr-px grid min-w-0 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map(({ entry, href }) => (
        <li key={`${entry.entityType}:${entry.id}`} className="min-w-0 border-b border-r border-border/70">
          <PickRow entry={entry} href={href} discussLive={discussLive} />
        </li>
      ))}
    </ul>
  );
}

/** Compact picker row: logo, name, chevron. The whole row is the link. */
function PickRow({
  entry,
  href,
  discussLive,
}: Readonly<{ entry: Entry; href: string | null; discussLive: boolean }>) {
  const body = (
    <>
      <OrgMark size="sm" name={entry.entityType === "product" && entry.detail ? entry.detail : entry.name} src={entry.logo} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm font-medium leading-snug text-foreground group-hover:text-brand">{entry.name}</span>
        {entry.detail ? <span className="block truncate text-[13px] leading-5 text-muted-foreground">{entry.detail}</span> : null}
      </span>
      <DemoBadge id={entry.demoId} />
      {href ? (
        <ChevronRight
          className="size-4 shrink-0 text-muted-foreground/60 transition-[transform,color] duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-brand motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
          aria-hidden
        />
      ) : null}
    </>
  );
  const shell =
    "group flex min-h-[3.75rem] min-w-0 items-center gap-3 px-3.5 py-2.5 transition-colors duration-150 ease-out motion-reduce:transition-none";
  if (!href) return <div className={shell}>{body}</div>;
  return (
    <Link
      href={href}
      aria-label={discussLive ? `Start a discussion about ${entry.name}` : undefined}
      className={cn(
        shell,
        "hover:bg-[color-mix(in_srgb,var(--brand)_3.5%,white)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
      )}
    >
      {body}
    </Link>
  );
}

/** A brand or product that has a thread, or one being linked. */
function ForumCard({
  entry,
  startHref,
  discussLive,
}: Readonly<{ entry: Entry; startHref: string; discussLive: boolean }>) {
  const goHref = `/forum/go/${entry.entityType}/${entry.id}`;
  const statusLabel = entry.mapped ? "Thread live" : entry.status === "failed" ? "Link failed" : "Thread pending";
  const note = entry.mapped
    ? "The thread is open on Vantage Forums."
    : entry.status === "failed"
      ? "The link to Vantage Forums did not complete. A new discussion can be started."
      : "A thread has been requested and is being linked on Vantage Forums.";
  return (
    <article className={cn(SURFACE, SURFACE_HOVER, "flex h-full min-w-0 flex-col p-4")}>
      <div className="flex min-w-0 items-start gap-3">
        <OrgMark name={entry.entityType === "product" && entry.detail ? entry.detail : entry.name} src={entry.logo} />
        <div className="min-w-0 flex-1">
          <h3 className="min-w-0 text-[15px] font-semibold leading-snug tracking-[-0.01em] text-foreground">
            {entry.publicHref ? (
              <Link href={entry.publicHref} className={cn("line-clamp-2 rounded-sm hover:text-brand hover:underline", FOCUS_RING)}>
                {entry.name}
              </Link>
            ) : (
              entry.name
            )}
          </h3>
          <p className="mt-0.5 line-clamp-1 text-[13px] text-muted-foreground">
            {[KIND_LABEL[entry.entityType], entry.detail].filter(Boolean).join(" · ")}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <DemoBadge id={entry.demoId} />
            {/* Green is for completed checks only: a live thread is a status. */}
            <Badge variant={entry.mapped ? "success" : entry.status === "failed" ? "warning" : "muted"}>{statusLabel}</Badge>
          </div>
        </div>
      </div>
      <p className="mt-3 text-[13px] leading-5 text-text-secondary">{note}</p>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-3.5">
        <Button asChild variant="outline" className="h-11 px-4 text-sm font-medium sm:h-9">
          <Link href={goHref}>
            {entry.mapped ? "Open discussion" : "View status"}
            <span className="sr-only"> for {entry.name}</span>
            <ArrowUpRight aria-hidden />
          </Link>
        </Button>
        {/* A pending thread is already on its way: one action only. A failed link can be started again. */}
        {discussLive && (entry.mapped || entry.status === "failed") ? (
          <Button asChild variant="ghost" className="h-11 px-3 text-sm font-medium text-text-secondary sm:h-9">
            <Link href={startHref}>
              <MessageSquarePlus aria-hidden />
              {entry.mapped ? "New thread" : "Start discussion"}
              <span className="sr-only"> about {entry.name}</span>
            </Link>
          </Button>
        ) : null}
      </div>
    </article>
  );
}
