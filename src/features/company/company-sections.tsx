import { CalendarClock, Factory, Globe, MapPin, MessageSquareReply, Quote, Star, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { CompanyCard, GigCard, JobCard, PersonCard, ProjectCard, ServiceCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { InitialsAvatar, orgInitials } from "@/components/identity/visuals";
import { EmptyState } from "@/components/states/empty-state";
import { PostCard } from "@/features/feed/feed-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { OrganisationReviewForm } from "@/features/company/org-forms";
import { VendorContactForm } from "@/features/company/vendor-contact-form";
import { CompanyActionBar } from "@/features/company/company-actions";
import { CompanyContactCard } from "@/features/company/company-contact-card";
import { CompanySharePanel } from "@/features/company/company-share-panel";
import { CompanyTrustBadges } from "@/features/company/company-trust-badges";
import type { EnquiryButtonData } from "@/features/enquiries/enquiry-button-data";
import { EnquiryCta } from "@/features/enquiries/enquiry-cta";
import { expiryText } from "@/features/company/company-record";
import { publicWebsiteHref } from "@/features/company/public-website";
import { projectTypeLabel } from "@/features/projects/project-card";
import { SectionUnavailable } from "@/features/company/section-unavailable";
import { Feature } from "@/components/feature-gate";
import { ActionRow, EvidenceChips, IdentitiSection, IdentityHeader, MetaLine } from "@/features/identiti/identiti-chrome";
import { hueFromId } from "@/lib/domain/passport-strength";
import { servicePricingLabel } from "@/features/company/service-pricing";
import { isDemoRecordId, noChecksLabel } from "@/lib/domain/demo";
import { openingFactValue } from "@/lib/domain/opening-facts";
import { credentialStateLabel, organisationTypeLabel } from "@/lib/domain/org-config";
import type { PostCardContexts } from "@/lib/domain/post-card-context";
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
  credentials = [],
  saved = false,
  openRoles = 0,
  credentialsUnavailable = false,
  ledger,
  teamHref = null,
  enquiry = null,
}: {
  org: Organisation;
  following: boolean;
  signedIn: boolean;
  canEdit: boolean;
  verifiedCredential: boolean;
  credentials?: OrgCredential[];
  saved?: boolean;
  /** Open jobs and gigs, for the share panel's "Now hiring" poster. */
  openRoles?: number;
  /** The credentials read failed: the hero must not claim there is no verified credential. */
  credentialsUnavailable?: boolean;
  /**
   * Where the hero's verification link goes. Without a `label` it must point at the ledger
   * itself; a link to anything else (the Credentials tab) carries its own label.
   */
  ledger?: { href: string; label?: string };
  /** Owners and admins, with crew invites on: the Team page (invite links, roster, confirmations). */
  teamHref?: string | null;
  /** The request button's data, and the public reply time when there is an honest one. */
  enquiry?: EnquiryButtonData | null;
}) {
  return (
    <IdentityHeader
      cover={org.coverPath}
      demoId={org.id}
      eyebrow={organisationTypeLabel(org.type)}
      title={org.name}
      avatar={
        <InitialsAvatar
          initials={orgInitials(org.name)}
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
            { key: "replies", icon: <MessageSquareReply />, content: enquiry?.replyTime },
          ]}
        />
      }
      evidence={
        <Feature
          flag="company-trust-badges"
          fallback={
            <EvidenceChips
              emptyLabel={
                credentialsUnavailable
                  ? "Verification status could not be loaded right now"
                  : noChecksLabel(org.id, "No verified business credential yet")
              }
              items={[{ key: "credential", label: "Verified business credential", show: verifiedCredential }]}
            />
          }
        >
          <CompanyTrustBadges
            organisationId={org.id}
            credentials={credentials}
            ledgerHref={ledger?.href}
            ledgerLabel={ledger?.label}
            unavailable={credentialsUnavailable}
          />
        </Feature>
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
              enquiry={enquiry}
              share={
                <Feature flag="company-share-panel">
                  <CompanySharePanel
                    slug={org.slug}
                    name={org.name}
                    openRoles={openRoles}
                    staff={canEdit}
                    passportKind={org.passportKind}
                  />
                </Feature>
              }
            />
          </ActionRow>
          {canEdit ? (
            <ActionRow className="border-t border-border pt-3">
              <Button variant="outline" asChild className={teamHref ? undefined : "col-span-2 sm:col-span-1"}>
                <Link href={`/companies/${org.slug}/edit`}>Edit business passport</Link>
              </Button>
              {teamHref ? (
                <Button variant="outline" asChild>
                  <Link href={teamHref}>
                    <Users aria-hidden />
                    Team & invites
                  </Link>
                </Button>
              ) : null}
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
    />
  );
}

export function ServiceCatalogue({
  services,
  canEdit,
  organisationId,
  organisationName,
  signedIn,
  slug,
  enquiry = null,
}: {
  services: OrgService[];
  canEdit?: boolean;
  organisationId?: string;
  organisationName?: string;
  signedIn?: boolean;
  slug?: string;
  /** The request button's data. Without it, the earlier contact dialog on each row. */
  enquiry?: EnquiryButtonData | null;
}) {
  if (services.length === 0) {
    return (
      <EmptyState
        title="No services listed"
        body="Services and coverage appear here when this organisation adds them to its business passport."
        action={
          canEdit && organisationId ? (
            <Button asChild>
              <Link href={`/companies/${slug}/edit`}>Add a service</Link>
            </Button>
          ) : undefined
        }
      />
    );
  }
  return (
    <DirectoryList>
      {services.map((s) => {
        const action = serviceRowAction(s, { canEdit, organisationId, organisationName, signedIn, slug, enquiry });
        return (
          <DirectoryListItem key={s.id}>
            <div className="min-w-0">
              {/* The row is the service itself, not a link to it, so its whole description shows. */}
              <ServiceCard service={{ ...s, pricingModel: servicePricingLabel(s.pricingModel) }} fullDescription />
              {/* empty:hidden: the request button renders nothing for the organisation's own team or a blocked pair.
                  From sm up the button keeps its own width and starts under the service name (16px padding,
                  44px icon, 14px gap). [&>div] is the wrapper a Demo or no-recipient button shares with its
                  note: items-start stops it stretching that button across the row. */}
              {action ? (
                <div className="border-t border-border/70 px-3.5 py-2.5 empty:hidden sm:px-4 sm:pl-[4.625rem] sm:[&>div]:items-start">
                  {action}
                </div>
              ) : null}
            </div>
          </DirectoryListItem>
        );
      })}
    </DirectoryList>
  );
}

/**
 * The action under one service row, or null. Without the organisation (the public passport)
 * the row is a record, not an action: quotes belong to Tatva Vertex, and enquiries start from
 * the full profile. The organisation's own staff never see a request button for their own
 * services. A viewer with a request already open gets none either: that request is to the
 * whole organisation and the page's own "Request sent · View" leads to it, so a row must not
 * read as a request about this service that was never sent.
 */
function serviceRowAction(
  service: OrgService,
  {
    canEdit,
    organisationId,
    organisationName,
    signedIn,
    slug,
    enquiry,
  }: Readonly<{
    canEdit?: boolean;
    organisationId?: string;
    organisationName?: string;
    signedIn?: boolean;
    slug?: string;
    enquiry: EnquiryButtonData | null;
  }>,
): ReactNode {
  if (!organisationId || !organisationName || !slug || canEdit) return null;
  if (enquiry?.state.open) return null;
  // Full width on phones (a 44px target); its own width from sm up, so a wide row does not
  // turn it into a long empty-looking bar with the label alone in the middle.
  if (enquiry) {
    return (
      <EnquiryCta
        target={{ kind: "organisation", id: organisationId, name: organisationName, serviceId: service.id }}
        viewerId={enquiry.viewerId}
        path={enquiry.path}
        state={enquiry.state}
        label="Ask about this service"
        defaultAsk="details"
        defaultNeed={service.name}
        variant="outline"
        className="w-full sm:w-auto"
        legacy={{ label: "Request this vendor", intent: "request", variant: "outline", className: "h-11 w-full sm:h-9 sm:w-auto" }}
      />
    );
  }
  return (
    <VendorContactForm
      organisationId={organisationId}
      organisationName={organisationName}
      signedIn={Boolean(signedIn)}
      signInHref={`/auth/sign-in?next=${encodeURIComponent(`/companies/${slug}`)}`}
      label="Request this vendor"
      intent="request"
      variant="outline"
      className="h-11 w-full sm:h-9 sm:w-auto"
    />
  );
}

/**
 * A brand page's services and credentials: the rows a company page shows on its Services and
 * Credentials tabs, so what an owner lists on the edit page shows on the brand page too.
 * Rendered on the server and passed to the brand view (a client component), since this module
 * holds server-only feature gates. A failed read says so. With no services, only the brand's
 * owners and admins get the box, with its prompt to add one.
 */
export function BrandCatalogueSections({
  org,
  services,
  credentials,
  unavailable = {},
  canEdit = false,
  isStaff = false,
  signedIn = false,
  enquiry = null,
}: {
  org: Pick<Organisation, "id" | "name" | "slug">;
  services: OrgService[];
  credentials: OrgCredential[];
  /** Reads that failed: each section shows a notice instead of an empty list. */
  unavailable?: { services?: boolean; credentials?: boolean };
  /** Owner or admin of the brand. */
  canEdit?: boolean;
  /** On the brand's staff (owner, admin or recruiter): no request buttons on its own services. */
  isStaff?: boolean;
  signedIn?: boolean;
  /** The request button's data. Without it, the earlier contact dialog on each row. */
  enquiry?: EnquiryButtonData | null;
}) {
  // Seed filler on a demonstration brand ("... Demonstration service.") says nothing about the service.
  const rows = isDemoRecordId(org.id)
    ? services.map((service) => ({ ...service, description: openingFactValue(service.description) }))
    : services;
  return (
    <>
      {unavailable.services || rows.length > 0 || canEdit ? (
        <IdentitiSection boxed id="services" title="Services">
          {unavailable.services ? (
            <SectionUnavailable what="services" />
          ) : (
            <ServiceCatalogue
              services={rows}
              canEdit={isStaff || canEdit}
              organisationId={org.id}
              organisationName={org.name}
              signedIn={signedIn}
              slug={org.slug}
              enquiry={enquiry}
            />
          )}
        </IdentitiSection>
      ) : null}
      {unavailable.credentials || credentials.length > 0 ? (
        <IdentitiSection
          boxed
          id="credentials"
          title="Credentials"
          description={unavailable.credentials ? undefined : "Each credential shows its state. Documents stay private."}
        >
          {unavailable.credentials ? (
            <SectionUnavailable what="credentials" />
          ) : (
            <OrganisationCredentials credentials={credentials} />
          )}
        </IdentitiSection>
      ) : null}
    </>
  );
}

export function OrganisationProjectGrid({ projects }: { projects: NetworkProject[] }) {
  if (projects.length === 0) {
    return (
      <EmptyState
        title="No projects yet"
        body="Work shows up when a project page names this organisation as client, contractor, or vendor."
        action={
          <Link href="/projects" className="text-sm font-medium text-brand hover:underline">
            Browse projects
          </Link>
        }
      />
    );
  }
  return (
    <DirectoryList>
      {projects.map((p) => (
        <DirectoryListItem key={p.id}>
          {/* Same type wording as /projects and the project page ("Campus", not "campus"). */}
          <ProjectCard project={p.type ? { ...p, type: projectTypeLabel(p.type) } : p} />
        </DirectoryListItem>
      ))}
    </DirectoryList>
  );
}

export function OrganisationPeople({
  people,
  inviteHref = null,
}: {
  people: PublicProfile[];
  /** Owners and admins, with crew invites on: where to invite the crew from the empty state. */
  inviteHref?: string | null;
}) {
  return (
    <div className="space-y-3">
      <p className="type-meta">Only people who opted to appear on this organisation.</p>
      {people.length === 0 ? (
        <EmptyState
          title="No public people yet"
          body="Linked professionals appear here once they make membership public on their passport."
          action={
            inviteHref ? (
              <Button asChild size="touch">
                <Link href={inviteHref}>Invite your crew</Link>
              </Button>
            ) : undefined
          }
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
        body="Verified, pending, and expired states appear once submitted. Document files stay private."
      />
    );
  }
  return (
    <DirectoryList>
      {credentials.map((c) => {
        const expired = c.verificationState === "expired" || c.verificationState === "revoked";
        const expiry = expiryText(c.expiryLabel, c.verificationState);
        const verified = c.verificationState === "verified";
        return (
          <DirectoryListItem key={c.id}>
            <div
              className={cn(
                "flex min-h-[4.25rem] min-w-0 items-center gap-3 px-3.5 py-3 sm:gap-3.5 sm:px-4 sm:py-3.5",
                expired && "bg-warning/5",
              )}
            >
              <div className="min-w-0 flex-1">
                <p className="type-card break-words">{c.name}</p>
                {expiry ? <p className="type-meta mt-0.5 text-muted-foreground">{expiry}</p> : null}
              </div>
              {/* The same words as the owner's edit page: listed but unchecked reads "Not verified". */}
              <Badge variant={expired ? "warning" : verified ? "verify" : "outline"}>
                {credentialStateLabel(c.verificationState)}
              </Badge>
            </div>
          </DirectoryListItem>
        );
      })}
    </DirectoryList>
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
  // A demonstration organisation has no clients: its sample text carries no rating and no verified label.
  const demo = isDemoRecordId(organisationId);
  return (
    <div className="space-y-3">
      {reviews.length === 0 ? (
        <EmptyState
          title="No verified reviews yet"
          body="Only project-linked client or employer reviews show here, labelled by relationship."
        />
      ) : (
        <DirectoryList>
          {reviews.map((r) => (
            <DirectoryListItem key={r.id}>
              <figure className="px-3.5 py-3.5 sm:px-4 sm:py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {demo ? (
                    <Badge variant="muted">Sample review</Badge>
                  ) : (
                    <Badge variant="verify">
                      {r.relationship === "verified_client" ? "Verified client review" : "Verified employer review"}
                    </Badge>
                  )}
                  {r.rating && !demo ? (
                    <span className="inline-flex items-center gap-1 text-sm font-semibold tabular-nums text-foreground">
                      <Star className="size-3.5 fill-current text-warning" aria-hidden />
                      {r.rating} / 5
                    </span>
                  ) : null}
                </div>
                {r.body ? (
                  <blockquote className="mt-2.5 flex gap-2 text-[15px] leading-7 text-text-secondary">
                    <Quote className="mt-1 size-4 shrink-0 text-border-strong" aria-hidden />
                    <span className="min-w-0 break-words">{r.body}</span>
                  </blockquote>
                ) : null}
              </figure>
            </DirectoryListItem>
          ))}
        </DirectoryList>
      )}
      {canReview && organisationId ? <OrganisationReviewForm organisationId={organisationId} /> : null}
    </div>
  );
}

export function OrganisationJobs({
  jobs,
  gigs,
  orgName,
  partial = false,
}: {
  jobs: JobPost[];
  gigs: GigPost[];
  orgName: string;
  /** The jobs or gigs read failed: an empty list is then not "no opportunities". */
  partial?: boolean;
}) {
  if (jobs.length === 0 && gigs.length === 0) {
    if (partial) return null;
    return (
      <EmptyState
        title="No opportunities yet"
        body="Jobs and gigs from this organisation list here. Browse open roles across the network meanwhile."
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
  canEdit = false,
  canEditDetails = canEdit,
  similarUnavailable = false,
  enquiry = null,
}: {
  org: Organisation;
  similar: Organisation[];
  signedIn: boolean;
  canEdit?: boolean;
  /** Owner/admin only: shows links into the edit form. Defaults to `canEdit`. */
  canEditDetails?: boolean;
  /** The similar-companies read failed: say so instead of "none to compare". */
  similarUnavailable?: boolean;
  /** The request button's data. Without it, the earlier contact dialog. */
  enquiry?: EnquiryButtonData | null;
}) {
  return (
    <aside className="min-w-0 space-y-5 lg:sticky lg:top-20 lg:self-start">
      <Feature
        flag="company-contact-card"
        fallback={<LegacyOrganisationContact org={org} signedIn={signedIn} enquiry={enquiry} />}
      >
        <CompanyContactCard org={org} signedIn={signedIn} canEdit={canEdit} canEditDetails={canEditDetails} enquiry={enquiry} />
      </Feature>
      {similarUnavailable || similar.length > 0 ? (
        <section aria-labelledby={`org-similar-${org.id}`}>
          <h2 id={`org-similar-${org.id}`} className="type-micro mb-3">
            Similar companies
          </h2>
          {similarUnavailable ? (
            <SectionUnavailable quiet what="similar companies" />
          ) : (
            <DirectoryList>
              {similar.slice(0, 3).map((o) => (
                <DirectoryListItem key={o.id}>
                  <CompanyCard org={o} />
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
        </section>
      ) : null}
    </aside>
  );
}

/** Contact block used while the "company-contact-card" feature is switched off. */
function LegacyOrganisationContact({
  org,
  signedIn,
  enquiry = null,
}: {
  org: Organisation;
  signedIn: boolean;
  enquiry?: EnquiryButtonData | null;
}) {
  const place = [org.locality, org.city].filter(Boolean).join(", ");
  // http(s) only, and never a placeholder host such as example.invalid.
  const website = publicWebsiteHref(org.website);
  return (
    <section className="rounded-lg border border-border bg-white p-3.5 sm:p-4" aria-labelledby={`org-contact-${org.id}`}>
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
        {website ? (
          <li>
            <a
              href={website}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 font-medium text-brand hover:underline sm:min-h-0"
            >
              <Globe className="size-4" aria-hidden /> Website
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </li>
        ) : null}
      </ul>
      <div className="mt-4 empty:hidden">
        {enquiry ? (
          <EnquiryCta
            target={{ kind: "organisation", id: org.id, name: org.name }}
            viewerId={enquiry.viewerId}
            path={enquiry.path}
            state={enquiry.state}
            label="Ask a question"
            defaultAsk="details"
            variant="outline"
            fullWidth
            legacy={{ label: "Contact this vendor", intent: "contact", variant: "outline", fullWidth: true, className: "h-11 sm:h-9" }}
          />
        ) : (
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
        )}
      </div>
    </section>
  );
}

/** How many of an organisation's posts its page prints, newest first. */
export const ORGANISATION_POSTS_SHOWN = 50;

export function OrganisationPosts({
  posts,
  org,
  contexts = {},
}: {
  posts: Post[];
  org: Organisation;
  /** Likes and comments, keyed by post id. */
  contexts?: PostCardContexts;
}) {
  if (posts.length === 0) {
    return <EmptyState title="No posts yet" body="Organisation updates appear here newest first once published to the feed." />;
  }
  return (
    <div className="space-y-3">
      {posts.slice(0, ORGANISATION_POSTS_SHOWN).map((p) => (
        <PostCard key={p.id} post={p} {...contexts[p.id]} organisation={org} />
      ))}
      {posts.length > ORGANISATION_POSTS_SHOWN ? (
        <p className="px-1 text-[13px] leading-5 text-muted-foreground">
          Showing the latest {ORGANISATION_POSTS_SHOWN} posts.
        </p>
      ) : null}
    </div>
  );
}
