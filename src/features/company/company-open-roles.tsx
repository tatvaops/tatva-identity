import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { GigCard, JobCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { splitOpenings, type Opening } from "@/lib/domain/company-ui-profile";
import type { GigPost, JobPost, Organisation } from "@/lib/types/identity";

function OpeningRow({ opening, orgName }: { opening: Opening; orgName: string }) {
  return opening.kind === "job" ? (
    <JobCard job={opening.item} organisationName={orgName} />
  ) : (
    <GigCard gig={opening.item} organisationName={orgName} />
  );
}

function OwnerPostActions({ org }: { org: Organisation }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild size="sm" className="h-11 px-4 sm:h-8">
        <Link href={`/jobs/create?organisationId=${org.id}`}>Post a job</Link>
      </Button>
      <Button asChild size="sm" variant="outline" className="h-11 px-4 sm:h-8">
        <Link href={`/gigs/create?organisationId=${org.id}`}>Post a gig</Link>
      </Button>
    </div>
  );
}

/**
 * Feature "company-open-roles" (overview spotlight): the newest open jobs and gigs with a
 * clear path to all of them. Hidden for visitors when nothing is open; owners get a CTA.
 *
 * `partial`: the jobs or the gigs read failed, so these lists are incomplete. Nothing is
 * then claimed about what is missing: no "no open roles" state and no exact open count.
 */
export function CompanyOpenRolesSpotlight({
  org,
  jobs,
  gigs,
  canEdit,
  partial = false,
}: {
  org: Organisation;
  jobs: JobPost[];
  gigs: GigPost[];
  canEdit: boolean;
  partial?: boolean;
}) {
  const { open } = splitOpenings(jobs, gigs);
  const headingId = `org-open-roles-${org.id}`;
  if (open.length === 0) {
    if (!canEdit || partial) return null;
    return (
      <EmptyState
        title="No open roles"
        body="Jobs and gigs you post appear here and on the Jobs tab. Applicants keep their verified passport attached."
        action={<OwnerPostActions org={org} />}
      />
    );
  }
  return (
    <section aria-labelledby={headingId} className="space-y-2.5">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        {/* Same header as the other overview blocks: brand eyebrow, then the section title. */}
        <div className="min-w-0">
          <p className="type-micro text-brand">Hiring</p>
          <h2 id={headingId} className="type-section mt-1 inline-flex flex-wrap items-center gap-2 sm:text-xl">
            Open roles
            <Badge variant="primary" className="tabular-nums">
              {open.length} {partial ? "loaded" : "open"}
            </Badge>
          </h2>
        </div>
        {open.length > 3 ? (
          <Link
            href={`/org/${org.slug}/jobs`}
            className="group inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
          >
            {partial ? "See all loaded" : `See all ${open.length}`}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
          </Link>
        ) : null}
      </div>
      <DirectoryList>
        {open.slice(0, 3).map((opening) => (
          <DirectoryListItem key={`${opening.kind}-${opening.item.id}`}>
            <OpeningRow opening={opening} orgName={org.name} />
          </DirectoryListItem>
        ))}
      </DirectoryList>
      {canEdit ? <OwnerPostActions org={org} /> : null}
    </section>
  );
}

/**
 * Feature "company-open-roles" (Jobs tab): open roles first; closed ones are collapsed
 * and labelled so visitors never apply to a filled post by mistake.
 */
export function CompanyOpeningsTab({
  org,
  jobs,
  gigs,
  canEdit,
  partial = false,
}: {
  org: Organisation;
  jobs: JobPost[];
  gigs: GigPost[];
  canEdit: boolean;
  /** One of the two reads failed: counts read "N loaded" and no empty state is shown. */
  partial?: boolean;
}) {
  const { open, full, closed } = splitOpenings(jobs, gigs);
  const count = (value: number) => (
    <span className="tabular-nums">
      {value}
      {partial ? " loaded" : ""}
    </span>
  );
  return (
    <div className="space-y-4">
      {open.length === 0 ? (
        partial ? null : (
        <EmptyState
          title="No open roles right now"
          body={
            closed.length > 0 || full.length > 0
              ? `${org.name} has no open jobs or gigs at the moment. Follow the organisation to hear when one opens.`
              : "Jobs and gigs from this organisation list here. Browse open roles across the network meanwhile."
          }
          action={
            canEdit ? (
              <OwnerPostActions org={org} />
            ) : (
              <Link href="/careers" className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0">
                Browse careers
              </Link>
            )
          }
        />
        )
      ) : (
        <section className="space-y-2.5" aria-labelledby={`org-openings-open-${org.id}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id={`org-openings-open-${org.id}`} className="type-micro">
              Open now · {count(open.length)}
            </h2>
            {canEdit ? <OwnerPostActions org={org} /> : null}
          </div>
          <DirectoryList>
            {open.map((opening) => (
              <DirectoryListItem key={`${opening.kind}-${opening.item.id}`}>
                <OpeningRow opening={opening} orgName={org.name} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </section>
      )}
      {full.length > 0 ? (
        <section className="space-y-2.5" aria-labelledby={`org-openings-full-${org.id}`}>
          <h2 id={`org-openings-full-${org.id}`} className="type-micro">
            Full · {count(full.length)}
          </h2>
          <p className="text-sm leading-6 text-muted-foreground">All seats on these gigs are taken. They are not open for applications.</p>
          <DirectoryList>
            {full.map((opening) => (
              <DirectoryListItem key={`${opening.kind}-${opening.item.id}`}>
                <OpeningRow opening={opening} orgName={org.name} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </section>
      ) : null}
      {closed.length > 0 ? (
        <details className="group rounded-2xl border border-border bg-white/70">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-sm font-medium text-text-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-4 [&::-webkit-details-marker]:hidden">
            <span>
              Closed · {count(closed.length)}
            </span>
            <span className="text-xs text-brand group-open:hidden">Show</span>
            <span className="hidden text-xs text-brand group-open:inline">Hide</span>
          </summary>
          <div className="border-t border-border p-2 opacity-80">
            <DirectoryList>
              {closed.map((opening) => (
                <DirectoryListItem key={`${opening.kind}-${opening.item.id}`}>
                  <OpeningRow opening={opening} orgName={org.name} />
                </DirectoryListItem>
              ))}
            </DirectoryList>
          </div>
        </details>
      ) : null}
    </div>
  );
}
