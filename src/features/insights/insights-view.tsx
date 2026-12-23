import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState } from "@/components/states/empty-state";
import { Feature } from "@/components/feature-gate";
import { InsightsPassportBreakdown } from "@/features/insights/insights-passport-breakdown";
import { PassportProgressCard } from "@/features/passport/passport-progress";
import { PROJECT_FLAGS } from "@/lib/features/registry/projects";
import type { PassportStrength } from "@/lib/domain/passport-strength";
import type { Organisation } from "@/lib/types/identity";
import { cn } from "@/lib/utils";

/** Desktop columns per metric count, so a group never draws empty cells. Literal strings for Tailwind. */
const LG_COLS = ["", "lg:grid-cols-1", "lg:grid-cols-2", "lg:grid-cols-3", "lg:grid-cols-4"] as const;

const LINK_CLASS =
  "inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0";

export function InsightsView({
  viewCount,
  uniqueViewers = 0,
  visibilityAvailable = true,
  connectionCount,
  followerCount,
  applicationCount,
  receivedCount,
  orgViewCount = 0,
  searchAppearanceCount = 0,
  projectViewCount = 0,
  passport,
  organisations,
}: Readonly<{
  viewCount: number;
  uniqueViewers?: number;
  /** False when profile-view and search counts cannot be read: say so instead of showing nothing. */
  visibilityAvailable?: boolean;
  connectionCount: number;
  followerCount: number;
  applicationCount: number;
  receivedCount: number;
  orgViewCount?: number;
  searchAppearanceCount?: number;
  projectViewCount?: number;
  passport: PassportStrength;
  organisations: Organisation[];
}>) {
  const groups = [
    {
      title: "Visibility",
      rows: [
        viewCount > 0 ? { label: "Profile views", value: viewCount } : null,
        uniqueViewers > 0 ? { label: "Unique viewers", value: uniqueViewers } : null,
        projectViewCount > 0 ? { label: "Project views", value: projectViewCount } : null,
        searchAppearanceCount > 0 ? { label: "Search appearances", value: searchAppearanceCount } : null,
      ],
    },
    {
      title: "Network",
      rows: [
        connectionCount > 0 ? { label: "Connections", value: connectionCount } : null,
        followerCount > 0 ? { label: "Followers", value: followerCount } : null,
      ],
    },
    {
      title: "Opportunities",
      rows: [
        applicationCount > 0 ? { label: "Applications you sent", value: applicationCount } : null,
        receivedCount > 0 ? { label: "Applications received", value: receivedCount } : null,
        orgViewCount > 0 ? { label: "Organisation views", value: orgViewCount } : null,
      ],
    },
  ]
    .map((group) => ({
      title: group.title,
      rows: group.rows.filter((row): row is { label: string; value: number } => row !== null),
    }))
    .filter((group) => group.rows.length > 0);
  return (
    <div className="space-y-4 sm:space-y-5">
      {visibilityAvailable ? null : (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-3 py-2.5 text-sm text-text-secondary">
          Profile views and search appearances are not available right now. No numbers are shown rather than guessed.
        </p>
      )}
      {groups.length === 0 ? (
        <EmptyState
          title="No activity yet"
          body="Views, connections, and applications count here only after they happen. Complete your passport and share its link to start."
          action={
            <Link href="/passport" className={LINK_CLASS}>
              Open your passport
            </Link>
          }
        />
      ) : (
        <div className="space-y-4 sm:space-y-5">
          {groups.map((group) => (
            <section key={group.title} aria-labelledby={`insights-${group.title.toLowerCase()}`}>
              <h2 id={`insights-${group.title.toLowerCase()}`} className="type-micro mb-2">
                {group.title}
              </h2>
              <dl
                className={cn(
                  "grid grid-cols-2 overflow-hidden rounded-lg border border-border bg-white",
                  LG_COLS[Math.min(group.rows.length, 4)],
                )}
              >
                {group.rows.map((metric, index) => (
                  <div
                    key={metric.label}
                    className={cn(
                      "-mb-px -mr-px min-w-0 border-b border-r border-border px-3 py-2.5 sm:px-4 sm:py-3.5",
                      // Below desktop an odd last metric fills its row instead of leaving an empty cell beside it.
                      index === group.rows.length - 1 && index % 2 === 0 && "max-lg:col-span-2",
                    )}
                  >
                    <dt className="text-xs leading-5 text-muted-foreground">{metric.label}</dt>
                    <dd className="mt-1 text-lg font-semibold tracking-tight tabular-nums text-foreground sm:text-xl">
                      {metric.value.toLocaleString("en-IN")}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <p className="text-xs text-pretty text-muted-foreground">Metrics with no recorded events are hidden rather than shown as zero.</p>
        </div>
      )}

      {/* The one progress reading, shared with /passport: what is filled in, never checks. */}
      <div>
        <PassportProgressCard strength={passport} />
        <Feature flag={PROJECT_FLAGS.insightsPassportBreakdown}>
          <InsightsPassportBreakdown components={passport.components} />
        </Feature>
      </div>

      {organisations.length > 0 ? (
        <section>
          <h2 className="type-micro mb-2">Your organisations</h2>
          <DirectoryList>
            {organisations.map((org) => (
              <DirectoryListItem key={org.id}>
                <Link
                  className="flex min-h-[3.5rem] items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium text-foreground hover:bg-surface-muted/70 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-4"
                  href={`/companies/${org.slug}`}
                >
                  <span className="min-w-0 truncate">{org.name}</span>
                  <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </section>
      ) : null}
    </div>
  );
}
