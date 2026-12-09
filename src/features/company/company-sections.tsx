import { CalendarClock, Factory, Globe, IdCard, MapPin, Quote, Star, Users } from "lucide-react";
import Link from "next/link";
import { CompanyCard, GigCard, JobCard, PersonCard, ProjectCard, ServiceCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { InitialsAvatar } from "@/components/identity/visuals";
import { EmptyState } from "@/components/states/empty-state";
import { PostCard } from "@/features/feed/feed-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { OrganisationReviewForm } from "@/features/company/org-forms";
import { QuoteBoundary } from "@/features/company/quote-boundary";
import { VendorContactForm } from "@/features/company/vendor-contact-form";
import { CompanyActionBar } from "@/features/company/company-actions";
import { ActionRow, EvidenceChips, IdentityHeader, MetaLine } from "@/features/identiti/identiti-chrome";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { organisationTypeLabel } from "@/lib/domain/org-config";
import { cn } from "@/lib/utils";
import type {
  GigPost,
  JobPost,
  NetworkProject,
  OrgCredential,
  OrgService,
  Organisation,
  Post,
  PublicProfile,
  ReviewRow,
} from "@/lib/types/identity";

export function CompanyHeader({
  org,
  following,
  signedIn,
  canEdit,
  verifiedCredential,
  saved = false,
}: {
  org: Organisation;
  following: boolean;
  signedIn: boolean;
  canEdit: boolean;
  verifiedCredential: boolean;
  saved?: boolean;
}) {
  return (
    <IdentityHeader
      cover={org.coverPath}
      demoId={org.id}
      eyebrow={<span className="capitalize">{organisationTypeLabel(org.type)}</span>}
      title={org.name}
      avatar={
        <InitialsAvatar
          initials={initialsFromName(org.name)}
          hue={hueFromId(org.id)}
          size={88}
          src={org.logoPath}
          className="rounded-lg bg-white ring-4 ring-white shadow-sm"
        />
      }
      headline={org.tagline}
      meta={
        <MetaLine
          items={[
            { key: "industry", icon: <Factory />, content: org.industry },
            { key: "city", icon: <MapPin />, content: org.city },
            { key: "founded", icon: <CalendarClock />, content: org.foundedYear ? `Founded ${org.foundedYear}` : null },
            { key: "team", icon: <Users />, content: org.teamSizeLabel },
          ]}
        />
      }
      evidence={
        <EvidenceChips
          emptyLabel="No verified business credential yet"
          items={[{ key: "credential", label: "Verified business credential", show: verifiedCredential }]}
        />
      }
      actions={
        <div className="space-y-3">
          <ActionRow>
            <CompanyActionBar
              organisationId={org.id}
              organisationName={org.name}
              slug={org.slug}
              createdBy={org.createdBy}
              following={following}
              signedIn={signedIn}
              type={org.type}
              saved={saved}
            />
          </ActionRow>
          {canEdit ? (
            <ActionRow className="border-t border-border pt-3">
              <Button variant="outline" asChild className="col-span-2 sm:col-span-1">
                <Link href={`/companies/${org.slug}/edit`}>Edit business passport</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href={`/jobs/create?organisationId=${org.id}`}>Post job</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href={`/gigs/create?organisationId=${org.id}`}>Post gig</Link>
              </Button>
            </ActionRow>
          ) : null}
        </div>
      }
    >
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <Link className="inline-flex min-h-11 items-center gap-1 font-medium text-brand hover:underline sm:min-h-0" href={`/org/${org.slug}/passport`}>
          <IdCard className="size-4" aria-hidden />
          Public business passport
        </Link>
        <Link className="inline-flex min-h-11 items-center gap-1 font-medium text-brand hover:underline sm:min-h-0" href={`/companies/${org.slug}/followers`}>
          <Users className="size-4" aria-hidden />
          Followers
        </Link>
      </div>
    </IdentityHeader>
  );
}

export function ServiceCatalogue({
  services,
  canEdit,
  organisationId,
  organisationName,
  signedIn,
  slug,
}: {
  services: OrgService[];
  canEdit?: boolean;
  organisationId?: string;
  organisationName?: string;
  signedIn?: boolean;
  slug?: string;
}) {
  if (services.length === 0) {
    return (
      <EmptyState
        title="No services yet"
        body="A service catalogue lists what this organisation actually provides, with the locations it covers. It fills in when the organisation adds services to its business passport."
        action={
          canEdit && organisationId ? (
            <Button asChild>
              <Link href={`/companies/${slug}/edit`}>Add a service from edit</Link>
            </Button>
          ) : undefined
        }
      />
    );
  }
  return (
    <DirectoryList>
      {services.map((s) => (
        <DirectoryListItem key={s.id}>
          <div className="min-w-0">
            <ServiceCard service={s} />
            <div className="border-t border-border/70 px-3.5 py-2.5 sm:px-4">
              {organisationId && organisationName && slug ? (
                <VendorContactForm
                  organisationId={organisationId}
                  organisationName={organisationName}
                  signedIn={Boolean(signedIn)}
                  signInHref={`/auth/sign-in?next=${encodeURIComponent(`/companies/${slug}`)}`}
                  label="Request this vendor"
                  intent="request"
                  variant="outline"
                  fullWidth
                  className="h-9"
                />
              ) : (
                <QuoteBoundary label="Request quote" variant="outline" fullWidth />
              )}
            </div>
          </div>
        </DirectoryListItem>
      ))}
    </DirectoryList>
  );
}

export function OrganisationProjectGrid({ projects }: { projects: NetworkProject[] }) {
  if (projects.length === 0) {
    return (
      <EmptyState
        title="No projects yet"
        body="Completed and in-progress work appears here when a project page names this organisation as client, contractor or vendor."
        action={
          <Link href="/projects" className="text-sm font-medium text-brand hover:underline">
            Browse projects on the network
          </Link>
        }
      />
    );
  }
  return (
    <DirectoryList>
      {projects.map((p) => (
        <DirectoryListItem key={p.id}>
          <ProjectCard project={p} />
        </DirectoryListItem>
      ))}
    </DirectoryList>
  );
}

export function OrganisationPeople({ people }: { people: PublicProfile[] }) {
  return (
    <div className="space-y-3">
      <p className="type-meta">Only people who opted to appear on this organisation.</p>
      {people.length === 0 ? (
        <EmptyState
          title="No public people yet"
          body="Professionals linked to this organisation appear here once they make their membership public on their own passport."
        />
      ) : (
        <DirectoryList>
          {people.map((p) => (
            <DirectoryListItem key={p.id}>
              <PersonCard profile={p} />
            </DirectoryListItem>
          ))}
        </DirectoryList>
      )}
    </div>
  );
}

export function OrganisationCredentials({ credentials }: { credentials: OrgCredential[] }) {
  if (credentials.length === 0) {
    return (
      <EmptyState
        title="No public credentials yet"
        body="Credential states (verified, pending, expired) can be shown here once submitted. Document files always stay private."
      />
    );
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {credentials.map((c) => {
        const expired = c.verificationState === "expired";
        const verified = c.verificationState === "verified";
        return (
          <li
            key={c.id}
            className={cn(
              "flex min-w-0 flex-col rounded-lg border bg-white p-4",
              expired ? "border-warning/40 bg-warning/5" : "border-border",
            )}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="type-card min-w-0 break-words">{c.name}</p>
              <Badge variant={expired ? "warning" : verified ? "verify" : "outline"} className="capitalize">
                {c.verificationState.replaceAll("_", " ")}
              </Badge>
            </div>
            {c.expiryLabel && <p className="mt-1.5 text-xs text-muted-foreground">{c.expiryLabel}</p>}
          </li>
        );
      })}
    </ul>
  );
}

export function OrganisationReviews({
  reviews,
  organisationId,
  canReview,
}: {
  reviews: ReviewRow[];
  organisationId?: string;
  canReview?: boolean;
}) {
  return (
    <div className="space-y-3">
      {reviews.length === 0 ? (
        <EmptyState
          title="No verified reviews yet"
          body="Only project-linked client or employer reviews appear here, each labelled with the relationship behind it."
        />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-white">
          {reviews.map((r) => (
            <li key={r.id}>
              <figure className="px-4 py-4 sm:px-5 sm:py-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="verify">
                    {r.relationship === "verified_client" ? "Verified client review" : "Verified employer review"}
                  </Badge>
                  {r.rating ? (
                    <span className="inline-flex items-center gap-1 text-sm font-semibold tabular-nums text-foreground">
                      <Star className="size-3.5 fill-current text-warning" aria-hidden />
                      {r.rating} / 5
                    </span>
                  ) : null}
                </div>
                {r.body ? (
                  <blockquote className="mt-3 flex gap-2 text-[15px] leading-7 text-text-secondary">
                    <Quote className="mt-1 size-4 shrink-0 text-border-strong" aria-hidden />
                    <span className="min-w-0 break-words">{r.body}</span>
                  </blockquote>
                ) : null}
              </figure>
            </li>
          ))}
        </ul>
      )}
      {canReview && organisationId ? <OrganisationReviewForm organisationId={organisationId} /> : null}
    </div>
  );
}

export function OrganisationJobs({ jobs, gigs, orgName }: { jobs: JobPost[]; gigs: GigPost[]; orgName: string }) {
  if (jobs.length === 0 && gigs.length === 0) {
    return (
      <EmptyState
        title="No opportunities yet"
        body="Jobs and gigs this organisation publishes list here. Browse open roles across the network meanwhile."
        action={
          <Link href="/careers" className="text-sm font-medium text-brand hover:underline">
            Browse careers
          </Link>
        }
      />
    );
  }
  return (
    <DirectoryList>
      {jobs.map((j) => (
        <DirectoryListItem key={j.id}>
          <JobCard job={j} organisationName={orgName} />
        </DirectoryListItem>
      ))}
      {gigs.map((g) => (
        <DirectoryListItem key={g.id}>
          <GigCard gig={g} organisationName={orgName} />
        </DirectoryListItem>
      ))}
    </DirectoryList>
  );
}

export function OrganisationContact({
  org,
  similar,
  signedIn,
}: {
  org: Organisation;
  similar: Organisation[];
  signedIn: boolean;
}) {
  const place = [org.locality, org.city].filter(Boolean).join(", ");
  return (
    <aside className="min-w-0 space-y-5 lg:sticky lg:top-20 lg:self-start">
      <section className="surface-card p-4 sm:p-5" aria-labelledby={`org-contact-${org.id}`}>
        <h2 id={`org-contact-${org.id}`} className="type-card">
          Contact
        </h2>
        <ul className="mt-3 space-y-2 text-sm">
          {place ? (
            <li className="flex items-start gap-2 text-text-secondary">
              <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 break-words">{place}</span>
            </li>
          ) : null}
          {org.website ? (
            <li>
              <a href={org.website} className="inline-flex min-h-11 items-center gap-2 font-medium text-brand hover:underline sm:min-h-0">
                <Globe className="size-4" aria-hidden /> Website
              </a>
            </li>
          ) : null}
        </ul>
        <div className="mt-4">
          <VendorContactForm
            organisationId={org.id}
            organisationName={org.name}
            signedIn={signedIn}
            signInHref={`/auth/sign-in?next=${encodeURIComponent(`/companies/${org.slug}`)}`}
            label="Contact this vendor"
            intent="contact"
            variant="outline"
            fullWidth
            className="h-11 sm:h-9"
          />
        </div>
      </section>
      <section aria-labelledby={`org-similar-${org.id}`}>
        <h2 id={`org-similar-${org.id}`} className="type-micro mb-3">
          Similar companies
        </h2>
        {similar.length === 0 ? <p className="text-sm text-muted-foreground">None to compare yet.</p> : null}
        <DirectoryList>
          {similar.slice(0, 3).map((o) => (
            <DirectoryListItem key={o.id}>
              <CompanyCard org={o} />
            </DirectoryListItem>
          ))}
        </DirectoryList>
      </section>
    </aside>
  );
}

export function OrganisationPosts({ posts, orgName }: { posts: Post[]; orgName: string }) {
  if (posts.length === 0) {
    return <EmptyState title="No posts yet" body="Updates this organisation publishes to the feed appear here, newest first." />;
  }
  return (
    <div className="space-y-3">
      {posts.map((p) => (
        <PostCard key={p.id} post={p} organisationName={orgName} />
      ))}
    </div>
  );
}
