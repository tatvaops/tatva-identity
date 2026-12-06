import Link from "next/link";
import { ArrowUpRight, Check, Circle, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/states/empty-state";
import { cn } from "@/lib/utils";
import type { PassportItemStatus, PassportStrength } from "@/lib/domain/passport-strength";
import type { Organisation } from "@/lib/types/identity";

const STATUS_COPY: Record<PassportItemStatus, { label: string; className: string; icon: typeof Check }> = {
  verified: { label: "Verified", className: "text-verify", icon: ShieldCheck },
  present: { label: "Added", className: "text-text-secondary", icon: Check },
  not_provided: { label: "Missing", className: "text-muted-foreground", icon: Circle },
};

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
  const missing = passport.components.filter((item) => !item.complete);
  const completeness = Math.max(0, Math.min(100, Math.round(passport.completeness)));

  return (
    <div className="space-y-6">
      {visibilityAvailable ? null : (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-3 py-2.5 text-sm text-text-secondary">
          Profile views and search appearances are not available right now. No numbers are shown rather than guessed.
        </p>
      )}
      {groups.length === 0 ? (
        <EmptyState
          title="No activity yet"
          body="Profile views, connections and applications are counted here only after they actually happen. Completing your passport and sharing its link is the fastest way to start."
          action={
            <Link href="/passport" className={LINK_CLASS}>
              Open your passport
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <section key={group.title} aria-labelledby={`insights-${group.title.toLowerCase()}`}>
              <h2 id={`insights-${group.title.toLowerCase()}`} className="type-micro mb-2.5">
                {group.title}
              </h2>
              <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border lg:grid-cols-4">
                {group.rows.map((metric) => (
                  <div key={metric.label} className="min-w-0 bg-white px-4 py-4 sm:px-5">
                    <dt className="text-xs leading-5 text-muted-foreground">{metric.label}</dt>
                    <dd className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                      {metric.value.toLocaleString("en-IN")}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <p className="text-xs text-muted-foreground">Metrics with no recorded events are hidden rather than shown as zero.</p>
        </div>
      )}

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="type-section">Passport completeness</h2>
            <p className="mt-1 text-sm text-text-secondary">Based on what is on your passport today.</p>
          </div>
          <p className="text-3xl font-semibold tracking-tight tabular-nums text-foreground">
            {completeness}
            <span className="text-lg text-muted-foreground">%</span>
          </p>
        </div>
        <div
          className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={completeness}
          aria-label="Passport completeness"
        >
          <div className="h-full rounded-full bg-brand" style={{ width: `${completeness}%` }} />
        </div>
        <ul className="mt-5 divide-y divide-border border-t border-border">
          {passport.components.map((item) => {
            const status = STATUS_COPY[item.status];
            const Icon = status.icon;
            return (
              <li key={item.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                <span className="flex min-w-0 items-start gap-2.5">
                  <Icon className={cn("mt-0.5 size-4 shrink-0", status.className)} aria-hidden />
                  <span className="min-w-0">
                    <span className="block font-medium text-foreground">{item.label}</span>
                    <span className="block break-words text-xs leading-5 text-muted-foreground">{item.detail}</span>
                  </span>
                </span>
                <span className={cn("shrink-0 text-xs font-medium", status.className)}>{status.label}</span>
              </li>
            );
          })}
        </ul>
        {missing.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface-muted px-3 py-2.5">
            <p className="text-sm text-text-secondary">
              Still missing: {missing.map((item) => item.label.toLowerCase()).join(", ")}.
            </p>
            <Link className={LINK_CLASS} href="/passport">
              Open passport
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        ) : null}
      </Card>

      {organisations.length > 0 ? (
        <Card className="p-5 sm:p-6">
          <h2 className="type-section">Your organisations</h2>
          <ul className="mt-3 divide-y divide-border border-t border-border">
            {organisations.map((org) => (
              <li key={org.id}>
                <Link
                  className="flex min-h-11 items-center justify-between gap-3 py-2.5 text-sm font-medium text-foreground hover:text-brand focus-visible:text-brand focus-visible:outline-none"
                  href={`/companies/${org.slug}`}
                >
                  <span className="min-w-0 truncate">{org.name}</span>
                  <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
