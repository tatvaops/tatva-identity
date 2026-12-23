import Link from "next/link";
import type { ReactNode } from "react";
import { BadgeCheck, ChevronRight, ClipboardCheck, Hourglass, MapPin, MessageSquareQuote, ShieldCheck } from "lucide-react";
import { DIRECTORY_STRETCH } from "@/components/cards/directory-list";
import { DemoBadge } from "@/components/identity/demo-badge";
import { ReportEntityButton } from "@/components/identity/safety-actions";
import { SaveButton } from "@/components/identity/save-button";
import { InitialsAvatar, OrgMonogram } from "@/components/identity/visuals";
import { YoutubeEmbed } from "@/components/identity/youtube-embed";
import { Feature } from "@/components/feature-gate";
import { Badge } from "@/components/ui/badge";
import { SectionUnavailable } from "@/features/company/section-unavailable";
import { PostCard } from "@/features/feed/feed-ui";
import { showsRealChecks } from "@/features/identiti/directory-shared";
import { projectTypeLabel } from "@/features/projects/project-card";
import {
  formatRecordDate,
  joinRoleLabels,
  orderMilestones,
  projectOrganisationCredits,
  projectPeopleCredits,
  projectRecordFacts,
  projectSectionLinks,
  recordDateAttribute,
  splitForPreview,
  type ContributorFact,
  type CreditedOrganisation,
  type CreditedPerson,
  type OrganisationLinkFact,
  type ProjectRecordFact,
} from "@/features/projects/project-detail-model";
import { ProjectMediaHero, ProjectMediaLightbox } from "@/features/projects/project-media-lightbox";
import { ProjectSectionNav } from "@/features/projects/project-section-nav";
import { ProjectShareActions } from "@/features/projects/project-share-actions";
import { ProjectShowMore } from "@/features/projects/project-show-more";
import { ProjectWalkthrough } from "@/features/projects/project-walkthrough";
import type { ProjectProductUse } from "@/lib/data/identiti";
import { isDemoRecordId, withoutDemoNote } from "@/lib/domain/demo";
import { brandPublicHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import type { PostCardContexts } from "@/lib/domain/post-card-context";
import { projectStatusLabel } from "@/lib/domain/project-directory";
import { buildProjectGallery, type GalleryItem } from "@/lib/domain/project-ui-gallery";
import { isFeatureEnabled } from "@/lib/features/flags";
import { PROJECT_FLAGS } from "@/lib/features/registry/projects";
import { publicMediaUrl } from "@/lib/media/public-url";
import { isUploadedVideoRef, youtubeEmbedUrl } from "@/lib/media/youtube";
import { OPERATOR_NAME } from "@/lib/trust/content";
import type {
  NetworkProject,
  Organisation,
  Post,
  ProjectMedia,
  ProjectMilestone,
  PublicProfile,
} from "@/lib/types/identity";
import { cn } from "@/lib/utils";

/** Sub-reads of the project page that can fail on their own. */
export type ProjectScrollFailures = Partial<
  Record<"contributors" | "companies" | "updates" | "gallery" | "products" | "milestones", boolean>
>;

/** Lands a jump below the sticky header and the section links. */
const SECTION = "min-w-0 scroll-mt-14";
const SECTION_TITLE = "type-title text-foreground";
const SUBHEAD = "text-sm font-semibold tracking-[-0.01em] text-foreground";
/** One hairline card per credit: the 12px card of /passport and the /projects list. */
const CREDIT_ROW =
  "group relative flex min-h-16 min-w-0 items-center gap-3 rounded-xl border border-border bg-white px-3.5 py-3 shadow-[var(--shadow-xs)] transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none";
const CREDIT_ROW_LINKED = cn(CREDIT_ROW, "hover:border-border-strong hover:shadow-[var(--shadow-sm)]");
const CREDIT_NAME =
  "block min-w-0 truncate text-[15px] font-semibold leading-snug tracking-[-0.015em] text-foreground transition-colors duration-150 group-hover:text-brand motion-reduce:transition-none";
const CREDIT_DETAIL = "mt-0.5 line-clamp-2 text-[13px] leading-5 text-muted-foreground";
const CREDIT_CHIPS = "relative z-10 mt-1.5 flex flex-wrap items-center gap-1.5";
const CREDIT_GRID = "grid gap-2 sm:grid-cols-2";
const PEOPLE_PREVIEW = 6;
const MILESTONE_PREVIEW = 5;
const UPDATE_PREVIEW = 3;
/** The label of a note the Tatva team typed in, as brand pages word it. */
const RECORDED_BY_TEAM = `Recorded by ${OPERATOR_NAME}, not independently verified`;

function SectionHeading({ id, children, description }: Readonly<{ id: string; children: ReactNode; description?: string }>) {
  return (
    <div className="max-w-2xl">
      <h2 id={id} className={SECTION_TITLE}>
        {children}
      </h2>
      {description ? <p className="mt-1.5 text-sm leading-6 text-text-secondary">{description}</p> : null}
    </div>
  );
}

function RowChevron() {
  return (
    <ChevronRight
      className="relative size-4 shrink-0 text-muted-foreground/60 transition-[transform,color] duration-150 group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
      aria-hidden
    />
  );
}

/** An organisation credited on the project, with every role it holds named once. */
function OrganisationCredit({ entry }: Readonly<{ entry: CreditedOrganisation<Organisation> }>) {
  const { org } = entry;
  const detail = [entry.roleLabel, entry.scope].filter(Boolean).join(" · ");
  const demo = isDemoRecordId(org.id);
  return (
    <div className={CREDIT_ROW_LINKED}>
      <OrgMonogram name={org.name} src={org.logoPath} size={40} />
      <div className="min-w-0 flex-1">
        <Link href={brandPublicHref(org.passportKind ?? "other", org.slug)} className={cn(CREDIT_NAME, DIRECTORY_STRETCH)}>
          {org.name}
        </Link>
        {detail ? <p className={CREDIT_DETAIL}>{detail}</p> : null}
        {entry.pending || demo ? (
          <div className={CREDIT_CHIPS}>
            {entry.pending ? (
              <Badge variant="muted">
                <Hourglass aria-hidden />
                Awaiting confirmation
              </Badge>
            ) : null}
            <DemoBadge id={org.id} />
          </div>
        ) : null}
      </div>
      <RowChevron />
    </div>
  );
}

/** A person who opted in to being shown on the project, with the role they held on it. */
function PersonCredit({ entry }: Readonly<{ entry: CreditedPerson<PublicProfile> }>) {
  const { person } = entry;
  const role = [entry.roleTitle ?? person.headline, entry.organisationName].filter(Boolean).join(" · ");
  const identityChecked = person.identityVerified && showsRealChecks(person.id);
  return (
    <div className={CREDIT_ROW_LINKED}>
      <InitialsAvatar initials={initialsFromName(person.fullName)} hue={hueFromId(person.id)} size={40} src={person.avatarPath} />
      <div className="min-w-0 flex-1">
        <Link href={personPublicHref(person.handle, person.occupationMode)} className={cn(CREDIT_NAME, DIRECTORY_STRETCH)}>
          {person.fullName}
        </Link>
        {role ? <p className="mt-0.5 line-clamp-2 text-[13px] leading-5 text-text-secondary">{role}</p> : null}
        {entry.contribution ? <p className="mt-0.5 line-clamp-1 text-[13px] leading-5 text-muted-foreground">{entry.contribution}</p> : null}
        {identityChecked || isDemoRecordId(person.id) ? (
          <div className={CREDIT_CHIPS}>
            {identityChecked ? (
              <Badge variant="verify">
                <BadgeCheck aria-hidden />
                Identity verified
              </Badge>
            ) : null}
            <DemoBadge id={person.id} />
          </div>
        ) : null}
      </div>
      <RowChevron />
    </div>
  );
}

/** The product page when both are known, the brand page when only the brand is. */
function materialHref(row: ProjectProductUse): string | null {
  if (!row.brand) return null;
  if (row.product) return `/product-brands/${row.brand.slug}/products/${row.product.slug}`;
  return brandPublicHref(row.brand.passportKind, row.brand.slug);
}

/** A product tagged on the project: what it is, whose it is, and where it went. */
function MaterialCredit({ row }: Readonly<{ row: ProjectProductUse }>) {
  const href = materialHref(row);
  const name = row.product?.name ?? "Product";
  const detail = [row.brand?.name, row.application, row.location].filter(Boolean).join(" · ");
  // A demonstration brand's product carries the Demo chip, so its seeded note drops its opening
  // "Demonstration use." sentence. A note that leaves nothing is left out.
  const demo = isDemoRecordId(row.brand?.id);
  const note = withoutDemoNote(row.brand?.id, row.endorsement);
  return (
    <div className={href ? CREDIT_ROW_LINKED : CREDIT_ROW}>
      <OrgMonogram name={row.brand?.name ?? name} src={row.brand?.logoPath} size={40} />
      <div className="min-w-0 flex-1">
        {href ? (
          <Link href={href} className={cn(CREDIT_NAME, DIRECTORY_STRETCH)}>
            {name}
          </Link>
        ) : (
          <p className={CREDIT_NAME}>{name}</p>
        )}
        {detail ? <p className={CREDIT_DETAIL}>{detail}</p> : null}
        {note ? <p className="mt-1 line-clamp-2 text-[13px] leading-5 text-text-secondary">{note}</p> : null}
        {row.verified || demo ? (
          <div className={CREDIT_CHIPS}>
            {row.verified ? (
              <Badge variant="verify">
                <BadgeCheck aria-hidden />
                Verified use
              </Badge>
            ) : null}
            <DemoBadge id={row.brand?.id} />
          </div>
        ) : null}
      </div>
      {href ? <RowChevron /> : null}
    </div>
  );
}

/** A proof note: the verification state, the QC notes or the client note. `source` says who stands behind it. */
function EvidenceNote({
  label,
  icon,
  tone = "neutral",
  quote = false,
  source,
  children,
}: Readonly<{ label: string; icon: ReactNode; tone?: "neutral" | "verified"; quote?: boolean; source?: string; children: ReactNode }>) {
  const verified = tone === "verified";
  return (
    <div
      className={cn(
        "min-w-0 rounded-xl border p-4 sm:p-5",
        verified ? "border-verify/25 bg-[color-mix(in_srgb,var(--verify)_5%,white)]" : "border-border bg-white shadow-[var(--shadow-xs)]",
      )}
    >
      <p
        className={cn(
          "inline-flex items-center gap-1.5 text-[13px] font-semibold [&_svg]:size-4 [&_svg]:shrink-0",
          verified ? "text-verify" : "text-foreground [&_svg]:text-brand",
        )}
      >
        {icon}
        {label}
      </p>
      {quote ? (
        <blockquote className="mt-2.5 whitespace-pre-line break-words border-l-2 border-brand/25 pl-3.5 font-display text-[1.0625rem] leading-7 text-foreground sm:text-[1.1875rem] sm:leading-8">
          {children}
        </blockquote>
      ) : (
        <p className="mt-2 max-w-[68ch] whitespace-pre-line break-words text-[15px] leading-7 text-text-secondary">{children}</p>
      )}
      {source ? <p className="type-meta mt-2.5">{source}</p> : null}
    </div>
  );
}

/** The record strip at the foot of the header. A count links to the section that lists it. */
function RecordFacts({ facts }: Readonly<{ facts: ProjectRecordFact[] }>) {
  if (facts.length === 0) return null;
  return (
    <dl
      aria-label="Project record"
      className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border px-4 py-3 sm:flex sm:flex-wrap sm:gap-x-10 sm:gap-y-3 sm:px-6 sm:py-4"
    >
      {facts.map((fact) => (
        <div key={fact.key} className="relative flex min-h-11 min-w-0 flex-col justify-center">
          <dt className="type-micro">{fact.label}</dt>
          <dd className="mt-1 break-words text-[15px] font-semibold tracking-tight tabular-nums text-foreground sm:text-base">
            {fact.href ? (
              <a
                href={fact.href}
                className="group inline-flex items-center gap-0.5 text-brand underline-offset-4 after:absolute after:inset-0 after:rounded-md hover:underline focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring"
              >
                {fact.value}
                <ChevronRight
                  className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none"
                  aria-hidden
                />
                <span className="sr-only">{` ${fact.label.toLowerCase()}, show the list`}</span>
              </a>
            ) : (
              fact.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The name, place, summary, lead credits and actions, under the cover and its photos. */
function ProjectHeader({
  project,
  galleryItems,
  lead,
  facts,
  photosFailed,
  saved,
  signedIn,
}: Readonly<{
  project: NetworkProject;
  galleryItems: GalleryItem[];
  lead: CreditedOrganisation<Organisation>[];
  facts: ProjectRecordFact[];
  photosFailed: boolean;
  saved: boolean;
  signedIn: boolean;
}>) {
  const place = [project.locality, project.city].filter(Boolean).join(", ");
  const leadRoles = lead.flatMap((entry) => entry.roles).filter((role) => role === "client" || role === "main_contractor");
  return (
    <header className="overflow-hidden rounded-xl border border-border bg-white shadow-[var(--shadow-card)] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
      <ProjectMediaHero items={galleryItems} projectName={project.name} />
      <div className="px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5">
        {/* The cover is read with the project, so it still shows when the photo read failed. */}
        {photosFailed ? <SectionUnavailable quiet what="all the photos of this project" className="mb-3" /> : null}
        <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
          {project.verified ? (
            <Badge variant="verify">
              <BadgeCheck aria-hidden />
              Verified project
            </Badge>
          ) : null}
          {/* Same wording and emphasis as the /projects listing card. */}
          {project.status ? (
            <Badge variant={project.status === "in_progress" ? "primary" : "muted"}>{projectStatusLabel(project.status)}</Badge>
          ) : null}
          {project.type ? <Badge variant="outline">{projectTypeLabel(project.type)}</Badge> : null}
          <DemoBadge id={project.id} />
        </div>
        <h1 id="project-title" className="type-page mt-2.5 break-words text-foreground">
          {project.name}
        </h1>
        {place ? (
          <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" aria-hidden />
            {place}
          </p>
        ) : null}
        {project.summary ? (
          <p className="mt-3 max-w-[68ch] whitespace-pre-line break-words text-[15px] leading-7 text-text-secondary sm:mt-4 sm:text-[17px] sm:leading-8">
            {project.summary}
          </p>
        ) : null}

        {lead.length > 0 ? (
          <ul
            aria-label={joinRoleLabels(leadRoles) ?? "Client and main contractor"}
            className={cn("mt-5 grid gap-2 border-t border-border pt-4", lead.length > 1 && "sm:grid-cols-2")}
          >
            {lead.map((entry) => (
              <li key={entry.org.id} className="min-w-0">
                <OrganisationCredit entry={entry} />
              </li>
            ))}
          </ul>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center gap-2 empty:hidden [&_button]:h-11 sm:[&_button]:h-9">
          {signedIn ? <SaveButton kind="project" id={project.id} saved={saved} /> : null}
          <Feature flag={PROJECT_FLAGS.shareLink}>
            <ProjectShareActions name={project.name} path={`/projects/${project.slug}`} />
          </Feature>
          {signedIn ? <ReportEntityButton entityKind="project" entityId={project.id} /> : null}
        </div>
      </div>
      <RecordFacts facts={facts} />
    </header>
  );
}

function TeamSection({
  partners,
  people,
  companiesFailed,
  peopleFailed,
}: Readonly<{
  partners: CreditedOrganisation<Organisation>[];
  people: CreditedPerson<PublicProfile>[];
  companiesFailed: boolean;
  peopleFailed: boolean;
}>) {
  const { shown, rest } = splitForPreview(people, PEOPLE_PREVIEW);
  const listed = partners.length > 0 || people.length > 0;
  return (
    <section id="team" aria-labelledby="project-team-heading" className={SECTION}>
      <SectionHeading
        id="project-team-heading"
        description={listed ? "Names appear here only after the company or the person confirms their part." : undefined}
      >
        Team
      </SectionHeading>
      <div className="mt-3 space-y-5 sm:mt-4">
        {companiesFailed ? <SectionUnavailable quiet what="the companies on this project" /> : null}
        {partners.length > 0 ? (
          <div>
            <h3 className={SUBHEAD}>Companies</h3>
            <ul className={cn(CREDIT_GRID, "mt-2.5")}>
              {partners.map((entry) => (
                <li key={entry.org.id} className="min-w-0">
                  <OrganisationCredit entry={entry} />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {peopleFailed ? <SectionUnavailable quiet what="the people on this project" /> : null}
        {people.length > 0 ? (
          <div>
            <h3 className={SUBHEAD}>People</h3>
            <ul className={cn(CREDIT_GRID, "mt-2.5")}>
              {shown.map((entry) => (
                <li key={entry.person.id} className="min-w-0">
                  <PersonCredit entry={entry} />
                </li>
              ))}
            </ul>
            {rest.length > 0 ? (
              <div className="mt-2.5">
                <ProjectShowMore count={rest.length} singular="person" plural="people">
                  <ul className={CREDIT_GRID}>
                    {rest.map((entry) => (
                      <li key={entry.person.id} className="min-w-0">
                        <PersonCredit entry={entry} />
                      </li>
                    ))}
                  </ul>
                </ProjectShowMore>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function MaterialsSection({ products, failed }: Readonly<{ products: ProjectProductUse[]; failed: boolean }>) {
  return (
    <section id="materials" aria-labelledby="project-materials-heading" className={SECTION}>
      <SectionHeading
        id="project-materials-heading"
        description={products.length > 0 ? "Products tagged on this project, with where they were used." : undefined}
      >
        Materials used
      </SectionHeading>
      <div className="mt-3 sm:mt-4">
        {failed ? (
          <SectionUnavailable quiet what="the products used on this project" />
        ) : (
          <ul className={CREDIT_GRID}>
            {products.map((row) => (
              <li key={row.id} className="min-w-0">
                <MaterialCredit row={row} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function EvidenceSection({
  project,
  testimonialOperatorEntered,
}: Readonly<{ project: NetworkProject; testimonialOperatorEntered?: boolean | null }>) {
  const notes = [project.verified, Boolean(project.qcNotes), Boolean(project.testimonial)].filter(Boolean).length;
  return (
    <section id="evidence" aria-labelledby="project-evidence-heading" className={SECTION}>
      <SectionHeading id="project-evidence-heading">Evidence</SectionHeading>
      <div className={cn("mt-3 grid gap-3 sm:mt-4", notes > 1 && "lg:grid-cols-2")}>
        {project.verified ? (
          <EvidenceNote label="Verified by the Tatva team" icon={<ShieldCheck aria-hidden />} tone="verified">
            Scope, companies and opted-in contributors are evidenced.
          </EvidenceNote>
        ) : null}
        {project.qcNotes ? (
          <EvidenceNote label="QC notes" icon={<ClipboardCheck aria-hidden />}>
            {project.qcNotes}
          </EvidenceNote>
        ) : null}
        {project.testimonial ? (
          // Set as the client's quote only when it is known not to be typed in by the Tatva team.
          <EvidenceNote
            label="Client note"
            icon={<MessageSquareQuote aria-hidden />}
            quote={testimonialOperatorEntered === false}
            source={testimonialOperatorEntered ? RECORDED_BY_TEAM : undefined}
          >
            {project.testimonial}
          </EvidenceNote>
        ) : null}
      </div>
      {project.verified ? null : <p className="type-meta mt-3">Not verified by the Tatva team yet.</p>}
    </section>
  );
}

function WalkthroughSection({ project, youtube }: Readonly<{ project: NetworkProject; youtube: boolean }>) {
  return (
    // Below the project facts, never above them. A YouTube video loads only when
    // the visitor asks for it, so an unavailable one cannot paint a dead frame.
    <section id="walkthrough" aria-labelledby="project-walkthrough-heading" className={SECTION}>
      <SectionHeading id="project-walkthrough-heading">Walkthrough</SectionHeading>
      <div className="mt-3 max-w-3xl sm:mt-4">
        {youtube ? (
          <ProjectWalkthrough url={project.youtubeUrl} title={`${project.name} walkthrough`} />
        ) : (
          <YoutubeEmbed url={project.youtubeUrl} title={`${project.name} walkthrough`} />
        )}
      </div>
    </section>
  );
}

/** Dated milestones on a rail. A milestone without a date shows none: the date is never guessed. */
function MilestoneList({ items }: Readonly<{ items: ProjectMilestone[] }>) {
  return (
    <ol className="mt-3 space-y-5 border-l border-border pl-5">
      {items.map((milestone) => {
        const label = formatRecordDate(milestone.occurredOn);
        const attribute = recordDateAttribute(milestone.occurredOn);
        return (
          <li key={milestone.id} className="relative min-w-0">
            <span
              aria-hidden
              className="absolute -left-[26.5px] top-1.5 size-3 rounded-full border-2 border-white bg-brand ring-1 ring-brand/30"
            />
            {label && attribute ? (
              <p className="type-meta">
                <time dateTime={attribute}>{label}</time>
              </p>
            ) : null}
            <p className="mt-0.5 break-words text-[15px] font-semibold leading-snug text-foreground">{milestone.title}</p>
            {milestone.body ? (
              <p className="mt-1 whitespace-pre-line break-words text-sm leading-6 text-text-secondary">{milestone.body}</p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function TimelineSection({
  milestones,
  updates,
  updateContexts,
  milestonesFailed,
  updatesFailed,
}: Readonly<{
  milestones: ProjectMilestone[];
  updates: Post[];
  updateContexts: PostCardContexts;
  milestonesFailed: boolean;
  updatesFailed: boolean;
}>) {
  const milestoneSplit = splitForPreview(milestones, MILESTONE_PREVIEW);
  const updateSplit = splitForPreview(updates, UPDATE_PREVIEW);
  return (
    <section id="timeline" aria-labelledby="project-timeline-heading" className={SECTION}>
      <SectionHeading id="project-timeline-heading">Timeline</SectionHeading>
      <div className="mt-3 max-w-3xl space-y-6 sm:mt-4">
        {milestonesFailed ? <SectionUnavailable quiet what="the milestones of this project" /> : null}
        {milestones.length > 0 ? (
          <div className="rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-xs)] sm:p-5">
            <h3 className={SUBHEAD}>Milestones</h3>
            <MilestoneList items={milestoneSplit.shown} />
            {milestoneSplit.rest.length > 0 ? (
              <div className="mt-4">
                <ProjectShowMore count={milestoneSplit.rest.length} singular="milestone" plural="milestones">
                  <MilestoneList items={milestoneSplit.rest} />
                </ProjectShowMore>
              </div>
            ) : null}
          </div>
        ) : null}
        {updatesFailed ? <SectionUnavailable quiet what="the updates on this project" /> : null}
        {updates.length > 0 ? (
          <div>
            <h3 className={SUBHEAD}>Updates</h3>
            <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">Posts that tag this project, newest first.</p>
            <div className="mt-3 space-y-3">
              {updateSplit.shown.map((post) => (
                <PostCard key={post.id} post={post} {...updateContexts[post.id]} />
              ))}
            </div>
            {updateSplit.rest.length > 0 ? (
              <div className="mt-3">
                <ProjectShowMore count={updateSplit.rest.length} singular="update" plural="updates" className="space-y-3">
                  {updateSplit.rest.map((post) => (
                    <PostCard key={post.id} post={post} {...updateContexts[post.id]} />
                  ))}
                </ProjectShowMore>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/**
 * Feature: projects-single-scroll.
 * The project as one scannable page: the cover and real photos first, then the
 * name, place and summary (once), the client and main contractor (an
 * organisation holding both is named once), and the record. Below it, only the
 * sections that have something to show: team, materials, evidence, video and a
 * dated timeline. A section whose read failed says so quietly instead of
 * pretending to be empty.
 */
export async function ProjectProfileScroll({
  project,
  contributors,
  companies,
  updates,
  updateContexts = {},
  gallery,
  products,
  milestones = [],
  organisationLinks = null,
  contributorFacts = null,
  testimonialOperatorEntered = null,
  saved = false,
  signedIn = false,
  unavailable = {},
}: Readonly<{
  project: NetworkProject;
  contributors: PublicProfile[];
  companies: Organisation[];
  updates: Post[];
  /** Who wrote each update, with its likes and comments, keyed by post id. */
  updateContexts?: PostCardContexts;
  gallery: ProjectMedia[];
  products: ProjectProductUse[];
  milestones?: ProjectMilestone[];
  /** Roles and scope of the linked organisations. Null when not read: roles are then left out. */
  organisationLinks?: OrganisationLinkFact[] | null;
  /** Roles of the opted-in people. Null when not read: roles are then left out. */
  contributorFacts?: ContributorFact[] | null;
  /**
   * network_projects.testimonial_operator_entered. True: the Tatva team typed the client note in, so it
   * is labelled as their record. False: set as the client's quote. Null when not read: a plain note.
   */
  testimonialOperatorEntered?: boolean | null;
  saved?: boolean;
  signedIn?: boolean;
  /** Sections whose read failed. A failed read returns no rows: say so, never "none yet". */
  unavailable?: ProjectScrollFailures;
}>) {
  const lightbox = await isFeatureEnabled(PROJECT_FLAGS.mediaLightbox);

  const photos = gallery.filter((item) => Boolean(item.storagePath));
  const cover = project.coverImageUrl ?? photos[0]?.storagePath ?? null;
  const galleryItems = buildProjectGallery(cover, photos);

  // Same tests the players use, so the video section never shows above nothing.
  // Demonstration records carry no video: a seeded link is a placeholder, not footage of the project.
  const isDemo = isDemoRecordId(project.id);
  // The Demo chip in the header labels a demonstration project, so its seeded texts drop their closing
  // "Demonstration project." style sentence. A note that leaves nothing is left out with its card.
  const shown: NetworkProject = isDemo
    ? {
        ...project,
        summary: withoutDemoNote(project.id, project.summary),
        qcNotes: withoutDemoNote(project.id, project.qcNotes),
        testimonial: withoutDemoNote(project.id, project.testimonial),
      }
    : project;
  const youtubeVideo = !isDemo && Boolean(youtubeEmbedUrl(project.youtubeUrl));
  const uploadedVideo =
    !isDemo && !youtubeVideo && Boolean(isUploadedVideoRef(project.youtubeUrl) && publicMediaUrl(project.youtubeUrl));
  const hasVideo = youtubeVideo || uploadedVideo;

  const failed = {
    companies: Boolean(unavailable.companies),
    contributors: Boolean(unavailable.contributors),
    products: Boolean(unavailable.products),
    milestones: Boolean(unavailable.milestones),
    updates: Boolean(unavailable.updates),
    gallery: Boolean(unavailable.gallery),
  };
  const credits = projectOrganisationCredits({
    clientId: project.clientOrganisationId,
    mainContractorId: project.mainContractorId,
    companies: failed.companies ? [] : companies,
    links: organisationLinks,
  });
  const people = failed.contributors ? [] : projectPeopleCredits(contributors, contributorFacts, companies);
  const productRows = failed.products ? [] : products;
  const milestoneRows = failed.milestones ? [] : orderMilestones(milestones);
  const updateRows = failed.updates ? [] : updates;

  // A static grid stands in for the viewer while the lightbox is switched off.
  const photoSection = !lightbox && galleryItems.length > 1;
  const teamContent = credits.partners.length > 0 || people.length > 0;
  const evidenceSection = shown.verified || Boolean(shown.qcNotes) || Boolean(shown.testimonial);
  const timelineContent = milestoneRows.length > 0 || updateRows.length > 0;

  const sections = projectSectionLinks({
    photos: photoSection,
    team: teamContent,
    materials: productRows.length > 0,
    evidence: evidenceSection,
    walkthrough: hasVideo,
    timeline: timelineContent,
  });
  const facts = projectRecordFacts({
    valueLabel: project.valueLabel,
    durationLabel: project.durationLabel,
    // A count from a failed read is not a count: the figure is left out.
    people: { count: failed.contributors ? null : people.length, href: people.length ? "#team" : null },
    companies: {
      count: failed.companies ? null : credits.lead.length + credits.partners.length,
      href: credits.partners.length ? "#team" : null,
    },
    photos: { count: failed.gallery ? null : galleryItems.length, href: photoSection ? "#photos" : null },
  });

  return (
    <div className="content-wrap pb-10 sm:pb-12">
      <article aria-labelledby="project-title" className="space-y-6 sm:space-y-8">
        <ProjectHeader
          project={shown}
          galleryItems={galleryItems}
          lead={credits.lead}
          facts={facts}
          photosFailed={failed.gallery}
          saved={saved}
          signedIn={signedIn}
        />

        <ProjectSectionNav sections={sections} />

        {photoSection ? (
          <section id="photos" aria-labelledby="project-photos-heading" className={SECTION}>
            <SectionHeading id="project-photos-heading">Photos</SectionHeading>
            <div className="mt-3 sm:mt-4">
              <ProjectMediaLightbox items={galleryItems} projectName={project.name} />
            </div>
          </section>
        ) : null}

        {teamContent || failed.companies || failed.contributors ? (
          <TeamSection
            partners={credits.partners}
            people={people}
            companiesFailed={failed.companies}
            peopleFailed={failed.contributors}
          />
        ) : null}

        {productRows.length > 0 || failed.products ? <MaterialsSection products={productRows} failed={failed.products} /> : null}

        {evidenceSection ? <EvidenceSection project={shown} testimonialOperatorEntered={testimonialOperatorEntered} /> : null}

        {hasVideo ? <WalkthroughSection project={project} youtube={youtubeVideo} /> : null}

        {timelineContent || failed.milestones || failed.updates ? (
          <TimelineSection
            milestones={milestoneRows}
            updates={updateRows}
            updateContexts={updateContexts}
            milestonesFailed={failed.milestones}
            updatesFailed={failed.updates}
          />
        ) : null}
      </article>
    </div>
  );
}
