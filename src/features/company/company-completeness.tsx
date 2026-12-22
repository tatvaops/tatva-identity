import Link from "next/link";
import { ArrowRight, CircleCheck, CircleDashed, ListChecks } from "lucide-react";
import { companyCompleteness } from "@/lib/domain/company-ui-profile";
import type { Organisation } from "@/lib/types/identity";
import { cn } from "@/lib/utils";

/**
 * Feature "company-completeness-checklist": owner/admin-only checklist of what visitors
 * look for on a business passport, each open item deep-linking to the right section of
 * the edit page. Counts real fields only; it is a to-do list, not a score.
 */
export function CompanyCompletenessCard({
  org,
  servicesCount,
  credentialsCount,
  projectsCount,
  peopleCount,
  teamHref = null,
}: {
  org: Organisation;
  servicesCount: number;
  credentialsCount: number;
  projectsCount: number;
  peopleCount: number;
  /** With crew invites on: the people item links to the Team page instead of the members form. */
  teamHref?: string | null;
}) {
  const result = companyCompleteness({ org, servicesCount, credentialsCount, projectsCount, peopleCount, teamHref });
  const open = result.items.filter((item) => !item.done);
  const doneItems = result.items.filter((item) => item.done);
  const headingId = `company-completeness-${org.id}`;
  const complete = open.length === 0;

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-2xl border border-border bg-white/95 p-3.5 shadow-[var(--shadow-xs)] motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-500 sm:p-4 print:hidden"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="type-micro inline-flex items-center gap-1.5 text-brand">
            <ListChecks className="size-3.5" aria-hidden />
            Only you and your admins see this
          </p>
          <h2 id={headingId} className="type-section mt-1 sm:text-xl">
            {complete ? "Business passport complete" : "Finish your business passport"}
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            {complete
              ? "Every item visitors look for is filled in. Keep credentials current so trust labels stay verified."
              : "Each item below is something buyers and candidates look for. Open one to jump straight to the field."}
          </p>
        </div>
        <p className="shrink-0 text-sm text-text-secondary">
          <span className="font-semibold tabular-nums text-foreground">{result.done}</span> of {result.total} done
        </p>
      </div>

      <div
        className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-secondary"
        role="progressbar"
        aria-label="Business passport checklist"
        aria-valuemin={0}
        aria-valuemax={result.total}
        aria-valuenow={result.done}
        aria-valuetext={`${result.done} of ${result.total} items done`}
      >
        <div
          className={cn(
            "h-full rounded-full motion-safe:transition-[width] motion-safe:duration-700 motion-safe:ease-out",
            complete ? "bg-verify" : "bg-brand",
          )}
          style={{ width: `${result.percent}%` }}
        />
      </div>

      {open.length > 0 ? (
        <ol className="mt-3 grid gap-1.5 sm:grid-cols-2">
          {open.slice(0, 6).map((item) => (
            <li key={item.id}>
              <Link
                href={item.href}
                className="group flex min-h-11 items-start gap-2.5 rounded-xl border border-border bg-white px-3 py-2.5 transition-colors hover:border-border-strong hover:bg-surface-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CircleDashed className="mt-0.5 size-4 shrink-0 text-border-strong" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-foreground">{item.label}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{item.hint}</span>
                </span>
                <ArrowRight
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-brand motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
                  aria-hidden
                />
              </Link>
            </li>
          ))}
        </ol>
      ) : null}

      {open.length > 6 || doneItems.length > 0 ? (
        <details className="group/details mt-2.5">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-md text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9 [&::-webkit-details-marker]:hidden">
            <span className="group-open/details:hidden">
              {open.length > 6
                ? `Show ${open.length - 6} more${doneItems.length > 0 ? ` and ${doneItems.length} completed` : ""}`
                : `Show ${doneItems.length} completed`}
            </span>
            <span className="hidden group-open/details:inline">Hide</span>
          </summary>
          <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
            {open.slice(6).map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  className="flex min-h-11 items-center gap-2.5 rounded-xl border border-border bg-white px-3 py-2 text-sm font-medium text-foreground hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <CircleDashed className="size-4 shrink-0 text-border-strong" aria-hidden />
                  {item.label}
                </Link>
              </li>
            ))}
            {doneItems.map((item) => (
              <li key={item.id} className="flex min-h-11 items-center gap-2.5 px-3 py-2 text-sm text-muted-foreground">
                <CircleCheck className="size-4 shrink-0 text-verify" aria-hidden />
                <span>
                  {item.label}
                  <span className="sr-only"> (done)</span>
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
