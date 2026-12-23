import { AdminHeader, AdminSectionNav, AdminTable } from "@/features/admin/admin-chrome";
import { GROWTH_GROUPS, type GrowthDashboard, type GrowthDemo, type GrowthGroup, type GrowthMetric } from "@/lib/admin/growth-data";
import { describeWeekChange, lastCompleteWeeks, weekOverWeek, type GrowthWeek, type WeekChange } from "@/lib/admin/growth-metrics";
import { humanizeKey } from "@/lib/domain/humanize";
import { cn } from "@/lib/utils";

const HEADER_BODY =
  "Real counts from the live database: totals since launch and the last 12 weeks, week by week. Nothing here is estimated, and a figure that cannot be read says so instead of showing zero.";

function formatCount(value: number) {
  return value.toLocaleString("en-IN");
}

/**
 * The date each metric is charted by, in words. The stored column ("profiles.created_at") stays in the
 * cell's title for whoever needs it; a metric this list does not know shows that column humanised.
 */
const SOURCE_LABELS: Readonly<Record<string, string>> = {
  members: "Profile creation dates",
  members_with_photo: "Profile creation dates",
  organisations: "Organisation creation dates",
  projects: "Project creation dates",
  jobs: "Job posting dates",
  gigs: "Gig posting dates",
  job_applications: "Job application dates",
  gig_applications: "Gig application dates",
  verifications_approved: "Operator decision dates",
  credentials_added: "Dates credentials were added",
  organisation_checks: "Check recording dates",
  journals_published: "Journal creation dates",
  posts: "Post creation dates",
  connections: "Dates connections were last updated",
};

function sourceLabel(metric: GrowthMetric) {
  return SOURCE_LABELS[metric.key] ?? humanizeKey(metric.source);
}

function groupId(group: GrowthGroup) {
  return `growth-${group.toLowerCase().replace(/[^a-z]+/g, "-")}`;
}

function demoText(demo: GrowthDemo) {
  if (demo.status === "included") return `May include demonstration data. ${demo.reason}`;
  if (demo.count === 0) return "No demonstration records found in this figure.";
  return `Excludes ${formatCount(demo.count)} demonstration ${demo.count === 1 ? "record" : "records"}.`;
}

/** An arrow for a change with a direction. None otherwise: a dash before "No activity…" read as a stray bullet. */
function changeGlyph(change: WeekChange) {
  if (change.kind === "up" || change.kind === "new") return "▲";
  if (change.kind === "down") return "▼";
  return null;
}

const CHART_HEIGHT = 56;
const BAR_WIDTH = 16;
const BAR_GAP = 4;

/** Twelve weekly bars. The week in progress is drawn as an outline so it is not read as a full week. */
function WeeklyBars({ metric, weeks }: Readonly<{ metric: GrowthMetric; weeks: readonly GrowthWeek[] }>) {
  const series = metric.weekly;
  if (!series) {
    return (
      <p className="flex h-[84px] items-center text-sm text-muted-foreground">
        {metric.weeklyIssue ?? "Weekly series unavailable."}
      </p>
    );
  }
  const max = Math.max(...series, 0);
  const sum = series.reduce((total, value) => total + value, 0);
  // A chart of empty weeks, or of one outlined bar for the week in progress, says less than a sentence.
  if (sum === 0) return <p className="text-xs text-muted-foreground">No activity in the last {series.length} weeks.</p>;
  if (sum === series[series.length - 1]) {
    return <p className="text-xs text-muted-foreground">No activity in the {series.length - 1} weeks before this one.</p>;
  }
  const width = series.length * (BAR_WIDTH + BAR_GAP) - BAR_GAP;
  const plot = CHART_HEIGHT - 2;
  const summary = `${metric.label} per week for the last ${series.length} weeks, oldest first: ${series.join(", ")}. The last week is still in progress.`;
  return (
    <figure className="m-0">
      <div className="flex items-end justify-between text-[11px] text-muted-foreground tabular-nums">
        <span>Last 12 weeks · {formatCount(sum)}</span>
        <span>Peak {formatCount(max)}</span>
      </div>
      <svg
        role="img"
        aria-label={summary}
        viewBox={`0 0 ${width} ${CHART_HEIGHT}`}
        preserveAspectRatio="none"
        className="mt-1 block h-14 w-full"
      >
        <line x1={0} x2={width} y1={CHART_HEIGHT - 0.5} y2={CHART_HEIGHT - 0.5} className="stroke-border" strokeWidth={1} />
        {series.map((value, index) => {
          const week = weeks[index];
          const height = max > 0 && value > 0 ? Math.max(3, Math.round((value / max) * plot)) : 0;
          const x = index * (BAR_WIDTH + BAR_GAP);
          const title = `Week of ${week.label}${week.inProgress ? " (in progress)" : ""}: ${formatCount(value)}`;
          return (
            <g key={week.startIso}>
              {/* Full-height hit area so the native tooltip is easy to reach, even for empty weeks. */}
              <rect x={x - BAR_GAP / 2} y={0} width={BAR_WIDTH + BAR_GAP} height={CHART_HEIGHT} fill="transparent">
                <title>{title}</title>
              </rect>
              {height > 0 ? (
                <rect
                  x={week.inProgress ? x + 0.75 : x}
                  y={CHART_HEIGHT - 1 - height + (week.inProgress ? 0.75 : 0)}
                  width={week.inProgress ? BAR_WIDTH - 1.5 : BAR_WIDTH}
                  height={week.inProgress ? Math.max(1.5, height - 0.75) : height}
                  rx={2}
                  className={cn(
                    "pointer-events-none",
                    week.inProgress ? "fill-surface stroke-[var(--ops-accent)]" : "fill-[var(--ops-accent)]",
                  )}
                  strokeWidth={week.inProgress ? 1.5 : 0}
                  vectorEffect="non-scaling-stroke"
                />
              ) : null}
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-muted-foreground tabular-nums" aria-hidden="true">
        <span>{weeks[0]?.label}</span>
        <span>{weeks[weeks.length - 1]?.label} (in progress)</span>
      </div>
      {/* Visible, keyboard- and touch-reachable figures for every week; no client JS needed. */}
      <details className="mt-1.5 text-xs">
        <summary className="inline-flex min-h-6 cursor-pointer items-center rounded-sm text-text-secondary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ops-accent)]">
          Weekly figures
        </summary>
        <table className="mt-1.5 w-full border-collapse text-left tabular-nums">
          <caption className="sr-only">{metric.label} by week, Monday to Sunday in India time</caption>
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th scope="col" className="py-1 pr-2 font-medium">
                Week starting
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Count
              </th>
            </tr>
          </thead>
          <tbody>
            {series.map((value, index) => (
              <tr key={weeks[index].startIso} className="border-b border-border last:border-b-0">
                <th scope="row" className="py-1 pr-2 font-normal text-text-secondary">
                  {weeks[index].label}
                  {weeks[index].inProgress ? " (in progress)" : ""}
                </th>
                <td className="py-1 text-right text-ink">{formatCount(value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function MetricTile({ metric, weeks }: Readonly<{ metric: GrowthMetric; weeks: readonly GrowthWeek[] }>) {
  const complete = metric.weekly ? lastCompleteWeeks(metric.weekly) : null;
  const change = complete ? weekOverWeek(complete.latest, complete.previous) : null;
  const thisWeek = metric.weekly ? metric.weekly[metric.weekly.length - 1] : null;
  const glyph = change ? changeGlyph(change) : null;
  // No activity in any full week: the line under the figures says so, so the change line would only repeat it.
  const quiet = metric.weekly ? metric.weekly.slice(0, -1).every((value) => value === 0) : false;
  const headingId = `growth-metric-${metric.key}`;
  return (
    <article aria-labelledby={headingId} className="flex flex-col rounded-md border border-border bg-surface px-3.5 py-3">
      <h3 id={headingId} className="type-micro">
        {metric.label}
      </h3>
      <p className="mt-0.5 flex items-baseline gap-2">
        {metric.total === null ? (
          <span className="text-xl font-semibold tracking-tight text-muted-foreground">Unavailable</span>
        ) : (
          <span className="text-2xl font-semibold tracking-tight tabular-nums text-ink">{formatCount(metric.total)}</span>
        )}
        <span className="text-xs text-muted-foreground">since launch</span>
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">{metric.description}</p>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 border-t border-border pt-2.5 text-sm">
        <div>
          <dt className="text-[11px] text-muted-foreground">Last full week</dt>
          <dd className="font-semibold tabular-nums text-ink">{complete ? formatCount(complete.latest) : "Unavailable"}</dd>
        </div>
        <div>
          <dt className="text-[11px] text-muted-foreground">This week so far</dt>
          <dd className="font-semibold tabular-nums text-ink">{thisWeek === null ? "Unavailable" : formatCount(thisWeek)}</dd>
        </div>
      </dl>
      {quiet ? null : (
        <p className="mt-1.5 min-h-[1.25rem] text-xs text-text-secondary tabular-nums">
          {change && complete ? (
            <>
              {glyph ? (
                <span aria-hidden="true" className="mr-1 text-[10px]">
                  {glyph}
                </span>
              ) : null}
              {describeWeekChange(change)}
              {change.kind === "up" || change.kind === "down" || change.kind === "new"
                ? ` (${formatCount(complete.previous)} → ${formatCount(complete.latest)})`
                : ""}
            </>
          ) : (
            "Week-over-week change unavailable."
          )}
        </p>
      )}

      <div className="mt-3">
        <WeeklyBars metric={metric} weeks={weeks} />
      </div>

      <p
        className={cn(
          "mt-3 border-t border-border pt-2 text-xs",
          metric.demo.status === "included" ? "text-amber-900" : "text-muted-foreground",
        )}
      >
        {metric.demo.status === "included" ? <span className="font-semibold">Note: </span> : null}
        {demoText(metric.demo)}
      </p>
      {metric.timeNote ? <p className="mt-1 text-xs text-muted-foreground">{metric.timeNote}</p> : null}
    </article>
  );
}

export function GrowthView({ dashboard }: Readonly<{ dashboard: GrowthDashboard }>) {
  if (!dashboard.available) {
    return (
      <div>
        <AdminHeader title="Growth" body={HEADER_BODY} />
        <p className="border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="status">
          Growth figures are unavailable. {dashboard.reason}
        </p>
      </div>
    );
  }
  const { weeks, metrics } = dashboard;
  const groups = GROWTH_GROUPS.map((group) => ({ group, items: metrics.filter((metric) => metric.group === group) })).filter(
    (entry) => entry.items.length > 0,
  );
  // A metric is affected when its total or its weekly series failed to load. The deliberate
  // row cap on the weekly series is not a failure and is explained inside its own tile.
  const unreadable = metrics.filter((metric) => metric.total === null || metric.weeklyFailed).length;
  // Per-metric demonstration-count failures; a failed list read is covered by the banner above it.
  const demoUnseparated = dashboard.manifestIssue ? 0 : metrics.filter((metric) => metric.demo.status === "included").length;
  const generated = new Date(dashboard.generatedAt).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });
  return (
    <div>
      <AdminHeader title="Growth" body={HEADER_BODY} />
      <AdminSectionNav
        items={[...groups.map((entry) => ({ href: `#${groupId(entry.group)}`, label: entry.group })), { href: "#growth-since-launch", label: "Since launch" }]}
      />

      <div className="mb-4 max-w-3xl text-xs text-muted-foreground">
        <p>Figures as of {generated} IST.</p>
        <details className="mt-0.5">
          <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-sm text-text-secondary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ops-accent)] sm:min-h-6">
            How these are counted
          </summary>
          <p className="mt-1 leading-relaxed">
            Weeks run Monday to Sunday in India time (IST). The current week, from {weeks[weeks.length - 1]?.label}, is still in
            progress and is drawn as an outlined bar; week-over-week change compares the two most recent full weeks.
            Demonstration records are removed from every figure unless a tile says otherwise: a record counts as demonstration
            when it, or the profile or organisation it belongs to, is on the demonstration list. Counts include records operators
            created from this console on someone&apos;s behalf, and rows that operators have hidden from the public network.
          </p>
        </details>
      </div>

      {dashboard.manifestIssue ? (
        <p className="mb-4 border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="status">
          {dashboard.manifestIssue} Every figure on this page may therefore include demonstration data.
        </p>
      ) : null}
      {unreadable > 0 ? (
        <p className="mb-4 border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="status">
          {unreadable} of {metrics.length} metrics could not be fully read just now: a total or a weekly series is marked
          Unavailable. Reload to try again.
        </p>
      ) : null}
      {demoUnseparated > 0 ? (
        <p className="mb-4 border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="status">
          Demonstration records could not be counted for {demoUnseparated} of {metrics.length} metrics, so{" "}
          {demoUnseparated === 1 ? "that figure" : "those figures"} may include demonstration data. Each affected tile says
          so.
        </p>
      ) : null}

      {groups.map((entry) => (
        <section key={entry.group} id={groupId(entry.group)} aria-labelledby={`${groupId(entry.group)}-heading`} className="mb-8 scroll-mt-20">
          <h2 id={`${groupId(entry.group)}-heading`} className="type-section mb-3 text-base">
            {entry.group}
          </h2>
          {/* Two-tile groups fill the row as two columns; a third column would stay empty beside them. */}
          <div className={cn("grid gap-3 sm:grid-cols-2", entry.items.length >= 3 && "xl:grid-cols-3")}>
            {entry.items.map((metric) => (
              <MetricTile key={metric.key} metric={metric} weeks={weeks} />
            ))}
          </div>
        </section>
      ))}

      <section id="growth-since-launch" aria-labelledby="growth-since-launch-heading" className="scroll-mt-20">
        <h2 id="growth-since-launch-heading" className="type-section mb-3 text-base">
          Since launch
        </h2>
        <AdminTable
          caption="Totals since launch for every growth metric"
          headers={["Metric", "Since launch", "Last 12 weeks", "Demonstration data", "Source"]}
          stickyActions={false}
        >
          {metrics.map((metric) => (
            <tr key={metric.key}>
              <th scope="row" className="px-3 py-2 text-left font-medium">
                {metric.label}
                <span className="block text-xs font-normal text-muted-foreground">{metric.description}</span>
              </th>
              <td className="px-3 py-2 tabular-nums">
                {metric.total === null ? <span className="text-muted-foreground">Unavailable</span> : formatCount(metric.total)}
              </td>
              <td className="px-3 py-2 tabular-nums">
                {metric.weekly ? (
                  formatCount(metric.weekly.reduce((total, value) => total + value, 0))
                ) : (
                  <span className="text-muted-foreground">Unavailable</span>
                )}
              </td>
              <td className="px-3 py-2 text-xs text-muted-foreground">
                {metric.demo.status === "excluded"
                  ? metric.demo.count === 0
                    ? "None found"
                    : `${formatCount(metric.demo.count)} excluded`
                  : "May be included"}
              </td>
              <td className="px-3 py-2 text-xs text-muted-foreground" title={metric.source}>
                {sourceLabel(metric)}
              </td>
            </tr>
          ))}
        </AdminTable>
      </section>
    </div>
  );
}
