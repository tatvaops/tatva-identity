"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, CalendarClock, Check, CirclePlay, MapPin, MessageSquareReply, Minus, Pencil, Sparkles } from "lucide-react";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/states/empty-state";
import { InitialsAvatar, orgInitials } from "@/components/identity/visuals";
import { useFeature } from "@/components/providers/feature-flags-provider";
import {
  calculateRequirementFit,
  FIT_LEVEL_LABELS,
  REQUIREMENT_OPTIONS,
  requirementCards,
  showRequirementFit,
  type FitLevel,
  type RequirementId,
} from "@/lib/domain/requirement-fit";
import { trustEvidenceChecks } from "@/lib/domain/trust-score";
import { isPlaceholderOperatorNote, operatorNoteFootnote, strengthEvidence, strengthEvidenceLine } from "@/features/identiti/strength-evidence";
import { hueFromId } from "@/lib/domain/passport-strength";
import type { IdentitiBrand, IdentitiProject } from "@/lib/data/identiti";
import type { BrandPerformance, BrandReviewPulse, BrandStrength } from "@/lib/data/brand-evidence";
import type { PublicProfile } from "@/lib/types/identity";
import { VendorContactForm } from "@/features/company/vendor-contact-form";
import type { EnquiryButtonData } from "@/features/enquiries/enquiry-button-data";
import { EnquiryCta } from "@/features/enquiries/enquiry-cta";
import { ENQUIRIES_FEATURE } from "@/lib/domain/enquiry";
import { SectionUnavailable } from "@/features/company/section-unavailable";
import type { BrandSectionFailures } from "@/features/identiti/brand-sections";
import { failedSectionNames } from "@/features/profile/section-load";
import { EvidenceIncompleteNote } from "@/features/profile/section-load-parts";
import { PersonCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { hasMedia } from "@/features/identiti/directory-shared";
import {
  BRAND_ACTION_FULL_ROW,
  BRAND_CONTACT_BAR_FLAG,
  BRAND_PILL_ROW,
  BrandCommunityLink,
  BrandContactBar,
  BrandFilterPill,
  BrandProjectGallery,
  BrandProjectRow,
  BrandProofStrip,
  BrandSaveAction,
  BrandVideoLink,
  ProjectVerifiedChip,
} from "@/features/identiti/product-brand-view";
import {
  ActionRow,
  EvidenceChips,
  IdentitiChip,
  IdentitiSection,
  IdentityHeader,
  MetaLine,
  ReadableText,
  StarRating,
  formatInr,
} from "@/features/identiti/identiti-chrome";
import { publicVideoHref } from "@/lib/media/public-url";
import { DEMO_CHECKS_NOTE, isDemoRecordId, noChecksLabel } from "@/lib/domain/demo";
import { openingFactValue } from "@/lib/domain/opening-facts";
import { projectStatusLabel } from "@/lib/domain/project-directory";
import { cn } from "@/lib/utils";

// Fit is worked out from what the brand published about itself, so it never wears the green "verified" treatment.
const FIT_VARIANT: Record<FitLevel, BadgeVariant> = { strong: "brand", good: "outline", clarify: "warning", unknown: "neutral" };

/** The brand's part in a project that names it. */
export type BrandProjectRole = "client" | "main_contractor" | "client_and_contractor";

/**
 * What the server knows about each project linked to the brand. Only a completed project
 * the brand was main contractor on is delivered work; the rest are linked projects.
 */
export type BrandProjectDelivery = {
  deliveredIds: string[];
  byId: Record<string, { status: string; role: BrandProjectRole }>;
  /** False when the read stopped at its page size: more delivered work may exist than is counted. */
  complete?: boolean;
};

const ROLE_LABELS: Record<BrandProjectRole, string> = {
  client: "Client",
  main_contractor: "Main contractor",
  client_and_contractor: "Client and main contractor",
};

/** Photo cards in the work section before "All projects". */
const GALLERY_PREVIEW = 4;
/** Rows of other linked projects before "All projects". */
const ROWS_PREVIEW = 4;

export function ServiceBrandView({
  brand,
  projects,
  performance,
  strengths,
  videos,
  ai,
  people,
  saved,
  signedIn,
  canEdit = false,
  isStaff = false,
  operatingYears = null,
  delivery,
  ownerPanel = null,
  catalogue = null,
  unavailable = {},
  enquiry = null,
}: {
  brand: IdentitiBrand;
  projects: IdentitiProject[];
  performance: BrandPerformance | null;
  strengths: BrandStrength[];
  videos: { id: string; title: string; youtube_url: string; duration_label: string | null }[];
  ai: BrandReviewPulse;
  people: PublicProfile[];
  saved: boolean;
  signedIn: boolean;
  /** The viewer is an owner or admin of this brand. Decided on the server. */
  canEdit?: boolean;
  /**
   * The viewer works for this brand (owner, admin or recruiter). Decided on the server.
   * Staff never get the visitor's request actions on their own brand's page.
   */
  isStaff?: boolean;
  /** Whole years since founding, worked out on the server in India time. Never recomputed in the browser. */
  operatingYears?: number | null;
  /**
   * Role and status of each linked project, read on the server. `null` means that read
   * failed and left out means it was not made: either way nothing is called delivered.
   */
  delivery?: BrandProjectDelivery | null;
  /** Owner checklist, rendered on the server only for an owner or admin. */
  ownerPanel?: ReactNode;
  /** The services and credentials listed on the edit page, rendered on the server (BrandCatalogueSections). */
  catalogue?: ReactNode;
  /** Sections whose read failed. Each shows a notice with retry, never its empty state. */
  unavailable?: BrandSectionFailures;
  /** The request button's data and reply time (getEnquiryPageContext). Without it, the earlier contact dialog. */
  enquiry?: EnquiryButtonData | null;
}) {
  const [requirement, setRequirement] = useState<RequirementId>("premium_interiors");
  const actionsRef = useRef<HTMLDivElement>(null);
  const contactBar = useFeature(BRAND_CONTACT_BAR_FLAG);
  // Structured requests (switch "company-enquiries"); off, the page is as it was.
  const requestsOn = useFeature(ENQUIRIES_FEATURE) && Boolean(enquiry);
  const fit = useMemo(
    () =>
      calculateRequirementFit(requirement, {
        designCapability: brand.designCapability,
        executionCapability: brand.executionCapability,
        typicalMinInr: brand.typicalValueMinInr,
        typicalMaxInr: brand.typicalValueMaxInr,
        serviceAreas: brand.serviceAreas,
        servingRegions: brand.servingRegions,
        deliverySlots: brand.deliverySlots,
        capabilityChips: brand.capabilityChips,
        projectTypes: projects.map((project) => project.type ?? ""),
      }),
    [requirement, brand, projects],
  );
  const fitCards = requirementCards(fit);
  // With fewer than two published facts every card would say "Not published": the module is left out.
  const showFit = showRequirementFit(fitCards);
  const trust = trustEvidenceChecks({
    gstVerified: brand.gstVerified,
    kycVerified: brand.kycVerified,
    verifiedProjects: projects.filter((project) => project.verified).length,
    verifiedReviews: brand.verifiedReviewCount,
    hasQcNotes: projects.some((project) => project.qcNotes),
  });
  const pulse = ai;
  // With nothing to summarise the card would only say so: it is left out. A failed load is still reported.
  const showPulse =
    pulse.state === "ai" ||
    pulse.state === "unavailable" ||
    (pulse.state === "operator_note" && !isPlaceholderOperatorNote(pulse.summary));
  // canEdit implies staff; a recruiter is staff without edit rights.
  const ownsPage = isStaff || canEdit;
  const range =
    brand.typicalValueMinInr != null && brand.typicalValueMaxInr != null
      ? `₹${formatInr(brand.typicalValueMinInr)}–₹${formatInr(brand.typicalValueMaxInr)}`
      : null;
  // A demonstration brand has completed no checks and delivered nothing, whatever its seeded rows say.
  const demo = isDemoRecordId(brand.id);
  // Its seeded video link is a placeholder, not this brand's footage: it is not offered.
  const showreel = demo ? undefined : videos[0];
  const showreelHref = publicVideoHref(showreel?.youtube_url);
  const discussHref = signedIn ? `/forum/new/service_brand/${brand.id}` : `/auth/sign-in?next=/service-brands/${brand.slug}`;
  const signInHref = `/auth/sign-in?next=/service-brands/${brand.slug}`;
  // Delivered work is a completed project the brand was main contractor on. A project it
  // commissioned as the client, or one still running, is linked but not delivered.
  const deliveredIds = new Set(delivery?.deliveredIds ?? []);
  const deliveredProjects = projects.filter((project) => deliveredIds.has(project.id));
  const otherProjects = projects.filter((project) => !deliveredIds.has(project.id));
  const hasDelivered = deliveredProjects.length > 0;
  const hero =
    brand.coverPath ||
    [...deliveredProjects, ...otherProjects].find((project) => hasMedia(project.coverImageUrl))?.coverImageUrl ||
    null;
  // The fallback count is the delivered projects on this page: with that read down there is no count to show.
  const deliveredCount = demo
    ? null
    : (performance?.completedProjects ?? (unavailable.projects || !delivery ? null : deliveredProjects.length));
  // From a read that stopped at its page size the count is a floor, and says so.
  const deliveredFloor = performance?.completedProjects == null && delivery?.complete === false ? "+" : "";
  const deliveredValue = deliveredCount ? `${deliveredCount}${deliveredFloor}` : null;
  const deliveryFailed =
    delivery === null && !demo && !unavailable.projects && projects.length > 0 && performance?.completedProjects == null;
  const stripMissing = [
    ...failedSectionNames(unavailable, { performance: "delivery performance", projects: "projects" }),
    ...(deliveryFailed ? ["delivered projects"] : []),
  ];
  // The project and QC checks below are worked out from the projects read.
  const trustPartial = Boolean(unavailable.projects);
  const performanceHint = performance ? performance.provenanceLabel : null;
  const hasCapacity = brand.deliverySlots != null || brand.designLeadWeeks != null || brand.activeCities != null;
  // Team members and blocked pairs get no request button, so no bar to hold one.
  const showBar = contactBar && !ownsPage && !(requestsOn && (enquiry?.state.own || enquiry?.state.blocked));
  const requirementLabel = REQUIREMENT_OPTIONS.find((option) => option.id === requirement)?.label ?? null;
  const requestAction = (className: string, inBar = false) =>
    enquiry ? (
      <EnquiryCta
        target={{ kind: "organisation", id: brand.id, name: brand.name }}
        viewerId={enquiry.viewerId}
        path={enquiry.path}
        state={enquiry.state}
        label="Request a callback"
        primary={!inBar}
        showNotes={!inBar}
        className={className}
        placeSuggestions={brand.serviceAreas}
        legacy={{ label: "Request this vendor", intent: "request", className }}
      />
    ) : (
      <VendorContactForm
        organisationId={brand.id}
        organisationName={brand.name}
        signedIn={signedIn}
        signInHref={signInHref}
        label="Request this vendor"
        intent="request"
        className={className}
      />
    );
  // With no showreel the one secondary action left takes the whole row on phones.
  const loneSecondary = showreel && showreelHref ? undefined : BRAND_ACTION_FULL_ROW;

  // Delivered builds lead as photo cards and the rest follow as rows. With nothing delivered,
  // the linked projects are the cards, each with its status and the brand's role on it.
  const galleryItems = (hasDelivered ? deliveredProjects : otherProjects).slice(0, GALLERY_PREVIEW).map((project) => {
    const fact = hasDelivered ? undefined : delivery?.byId[project.id];
    return {
      project: fact ? { ...project, status: fact.status } : project,
      note: fact ? ROLE_LABELS[fact.role] : undefined,
    };
  });
  const rowProjects = hasDelivered ? otherProjects.slice(0, ROWS_PREVIEW) : [];
  const moreProjects = projects.length > galleryItems.length + rowProjects.length;
  const workTitle = hasDelivered ? "Delivered work" : projects.length > 0 && !unavailable.projects ? "Linked projects" : "Projects";
  const workDescription =
    unavailable.projects || projects.length === 0
      ? undefined
      : hasDelivered
        ? `Completed projects with ${brand.name} as main contractor.`
        : `Projects that name ${brand.name} as client or main contractor.`;

  // No bottom padding on phones: the shell's ad slot (mt-8) or <main>'s own padding ends the page, as on
  // job and gig pages. BrandContactBar keeps its room at the end of the page (useContactBarRoom).
  const page = (
    <div className="content-wrap space-y-4 sm:space-y-5 sm:pb-10">
      <IdentityHeader
        cover={hero}
        demoId={brand.id}
        eyebrow={brand.categoryLabel ?? "Service brand"}
        title={brand.name}
        avatar={
          <InitialsAvatar
            initials={orgInitials(brand.name)}
            hue={hueFromId(brand.id)}
            size={88}
            src={brand.logoPath}
            className="rounded-lg bg-white ring-4 ring-white shadow-sm"
          />
        }
        headline={brand.tagline}
        meta={
          <MetaLine
            items={[
              { key: "city", icon: <MapPin />, content: brand.city },
              { key: "regions", content: brand.servingRegions ? `Serving ${brand.servingRegions}` : null },
              { key: "replies", icon: <MessageSquareReply />, content: enquiry?.replyTime },
              // The strip below gives the years in business; the founding year shows here only when it cannot.
              {
                key: "founded",
                icon: <CalendarClock />,
                content: brand.foundedYear && !operatingYears ? `Operating since ${brand.foundedYear}` : null,
              },
            ]}
          />
        }
        evidence={
          <EvidenceChips
            emptyLabel={noChecksLabel(brand.id, "Business verification not completed yet")}
            items={[
              { key: "gst", label: "GST verified", show: brand.gstVerified },
              { key: "kyc", label: "KYC verified", show: brand.kycVerified },
            ]}
          />
        }
        actions={
          <div ref={actionsRef}>
            <ActionRow>
              {canEdit ? (
                <Button asChild className={BRAND_ACTION_FULL_ROW}>
                  <Link href={`/companies/${brand.slug}/edit`}>
                    <Pencil aria-hidden />
                    Edit page
                  </Link>
                </Button>
              ) : null}
              {ownsPage ? (
                <Button asChild variant="outline" className={loneSecondary}>
                  <Link href={discussHref}>Start a forum thread</Link>
                </Button>
              ) : (
                requestAction(BRAND_ACTION_FULL_ROW)
              )}
              {ownsPage ? null : (
                <BrandSaveAction id={brand.id} saved={saved} signedIn={signedIn} signInHref={signInHref} className={loneSecondary} />
              )}
              {showreel && showreelHref ? (
                <Button asChild variant="outline">
                  <a href={showreelHref} target="_blank" rel="noopener noreferrer">
                    <CirclePlay aria-hidden />
                    Showreel
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </Button>
              ) : null}
            </ActionRow>
            {ownsPage ? null : <BrandCommunityLink href={discussHref} name={brand.name} />}
          </div>
        }
        footer={
          <>
            <BrandProofStrip
              label="Delivery record"
              items={[
                {
                  label: "Operating history",
                  value: operatingYears ? `${operatingYears} ${operatingYears === 1 ? "year" : "years"}` : null,
                  hint: brand.foundedYear ? `Since ${brand.foundedYear}` : null,
                },
                {
                  label: "Projects delivered",
                  value: deliveredValue,
                  hint: performance?.completedProjects != null ? performanceHint : "Completed as main contractor",
                  href: hasDelivered ? "#work" : undefined,
                },
                {
                  label: "On-time handovers",
                  value: performance?.onTimePct != null ? `${performance.onTimePct}%` : null,
                  hint: performanceHint,
                },
                // No typed quality score: the only rating on the page is the one worked out from verified reviews.
                { label: "Typical project", value: range },
              ]}
            />
            {/* Figures from a failed read are absent above; say so. */}
            <EvidenceIncompleteNote names={stripMissing} />
          </>
        }
      >
        {brand.averageRating != null || brand.capabilityChips.length > 0 ? (
          <div className="mt-3 space-y-3">
            <StarRating value={brand.averageRating} count={brand.verifiedReviewCount || null} />
            {brand.capabilityChips.length > 0 ? (
              // The brand's own list, under its own label so it never reads as one of the trust labels above.
              // Not "Services": that is the title of the brand's own service list further down.
              <div>
                <p className="type-micro text-muted-foreground">Capabilities</p>
                <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Capabilities">
                  {brand.capabilityChips.map((chip) => (
                    <li key={chip}>
                      <IdentitiChip>{chip}</IdentitiChip>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </IdentityHeader>

      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          {ownerPanel}

          <IdentitiSection
            boxed
            id="work"
            title={workTitle}
            description={workDescription}
            action={
              !unavailable.projects && moreProjects ? (
                <Link
                  href={`/projects?brand=${brand.slug}`}
                  className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline sm:min-h-0"
                >
                  All {projects.length} projects
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              ) : null
            }
          >
            {unavailable.projects ? (
              <SectionUnavailable what="projects" />
            ) : projects.length === 0 ? (
              <EmptyState
                title="No public projects yet"
                body="Delivered work appears when this brand and its clients opt a project into the network."
              />
            ) : (
              <>
                <BrandProjectGallery items={galleryItems} label={workTitle} />
                {rowProjects.length > 0 ? (
                  <div className="mt-4 border-t border-border pt-4">
                    <h3 className="type-card text-foreground">Other linked projects</h3>
                    <p className="mt-0.5 text-sm leading-6 text-muted-foreground">
                      Still running, or {brand.name} is named as the client. Not counted as delivered.
                    </p>
                    <ul className="mt-3 grid gap-2 sm:grid-cols-2" aria-label="Other linked projects">
                      {rowProjects.map((project) => {
                        const fact = delivery?.byId[project.id];
                        return (
                          <li key={project.id} className="min-w-0">
                            <BrandProjectRow
                              project={project}
                              heading="h4"
                              meta={
                                [fact ? ROLE_LABELS[fact.role] : null, fact ? projectStatusLabel(fact.status) : null, project.city]
                                  .filter(Boolean)
                                  .join(" · ") || null
                              }
                              chips={<ProjectVerifiedChip project={project} />}
                            />
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}
              </>
            )}
            {unavailable.videos ? <SectionUnavailable quiet what="the showreel" className="mt-3" /> : null}
            {showreel && showreelHref ? (
              <BrandVideoLink
                href={showreelHref}
                kind="Video walkthrough"
                title={showreel.title}
                duration={showreel.duration_label}
                className="mt-4"
              />
            ) : null}
          </IdentitiSection>

          {catalogue}

          {showFit ? (
            <IdentitiSection
              boxed
              id="fit"
              title={`Is ${brand.name} right for your project?`}
              description={`Based only on what ${brand.name} has published about itself, not on reviews or checked work. A guide, not a guarantee.`}
            >
              <div className={BRAND_PILL_ROW} role="group" aria-label="Choose your requirement">
                {REQUIREMENT_OPTIONS.slice(0, 4).map((option) => (
                  <BrandFilterPill key={option.id} active={requirement === option.id} onClick={() => setRequirement(option.id)}>
                    {option.label}
                  </BrandFilterPill>
                ))}
              </div>
              <ul className="mt-3 grid gap-2.5 sm:grid-cols-3" aria-label={`How ${brand.name} fits`}>
                {fitCards.map((card) => (
                  <li key={card.id} className="min-w-0 rounded-lg border border-border bg-surface-muted/60 p-3.5 sm:p-4">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                      <p className="type-card min-w-0">{card.label}</p>
                      <Badge variant={FIT_VARIANT[card.level]} size="md">
                        {FIT_LEVEL_LABELS[card.level]}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">{card.reason}</p>
                  </li>
                ))}
              </ul>
              {/* With a request already open the hero's "Request sent · View" leads to it: this button
                  would read the same and claim a request about this requirement that was never sent. */}
              {requestsOn && enquiry && !ownsPage && requirementLabel && !enquiry.state.open ? (
                <div className="mt-3 empty:hidden">
                  <EnquiryCta
                    target={{ kind: "organisation", id: brand.id, name: brand.name }}
                    viewerId={enquiry.viewerId}
                    path={enquiry.path}
                    state={enquiry.state}
                    label={`Ask ${brand.name} about ${requirementLabel.toLowerCase()}`}
                    defaultAsk="details"
                    defaultNeed={requirementLabel}
                    variant="outline"
                    className="h-auto min-h-11 w-full py-2 whitespace-normal sm:h-auto sm:min-h-9 sm:w-auto"
                    placeSuggestions={brand.serviceAreas}
                  />
                </div>
              ) : null}
            </IdentitiSection>
          ) : null}

          {unavailable.strengths ? (
            <IdentitiSection boxed id="strengths" title="Strengths this brand highlights">
              <SectionUnavailable what="strengths" />
            </IdentitiSection>
          ) : strengths.length > 0 ? (
            <IdentitiSection
              boxed
              id="strengths"
              title="Strengths this brand highlights"
              description="Stated by the brand or recorded by the Tatva team. Each row says who stands behind it."
            >
              <DirectoryList>
                {strengths.map((item) => {
                  const evidence = strengthEvidence(item, brand.verifiedReviewCount);
                  // Seed filler ("Demonstration strength copied from…") says nothing about the strength.
                  const body = demo ? openingFactValue(item.body) : item.body;
                  return (
                    <DirectoryListItem key={item.id}>
                      <div className="min-w-0 px-3.5 py-3 sm:px-4 sm:py-3.5">
                        <p className="type-card break-words">{item.title}</p>
                        {body ? (
                          <p className="mt-0.5 line-clamp-3 break-words text-sm leading-6 text-muted-foreground">{body}</p>
                        ) : null}
                        <p className="mt-1.5 break-words text-xs leading-5 text-muted-foreground">{strengthEvidenceLine(evidence)}</p>
                      </div>
                    </DirectoryListItem>
                  );
                })}
              </DirectoryList>
            </IdentitiSection>
          ) : null}

          {brand.about ? (
            <IdentitiSection boxed id="about" title={`About ${brand.name}`}>
              <ReadableText>{brand.about}</ReadableText>
            </IdentitiSection>
          ) : null}

          {unavailable.people ? (
            <IdentitiSection boxed title="People on these projects">
              <SectionUnavailable what="people on these projects" />
            </IdentitiSection>
          ) : people.length > 0 ? (
            <IdentitiSection
              boxed
              title="People on these projects"
              description="People who opted in to being shown on projects that name this brand as client or main contractor."
            >
              <DirectoryList>
                {people.map((person) => (
                  <DirectoryListItem key={person.id}>
                    <PersonCard profile={person} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            </IdentitiSection>
          ) : null}
        </div>

        <aside className="min-w-0 space-y-4 sm:space-y-5 lg:sticky lg:top-20">
          <section className="rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-xs)]" aria-labelledby="service-trust">
            <h2 id="service-trust" className="type-card">Trust evidence</h2>
            {demo ? (
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{DEMO_CHECKS_NOTE}</p>
            ) : (
              <>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">Each check is either on file or not yet. There is no hidden score.</p>
                <ul className="mt-3 divide-y divide-border text-sm">
                  {trust.breakdown.map((row) => (
                    <li key={row.label} className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0">
                      {row.ok ? (
                        <Check className="mt-0.5 size-4 shrink-0 text-verify" aria-hidden />
                      ) : (
                        <Minus className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                      )}
                      <span className={cn("min-w-0", row.ok ? "text-foreground" : "text-muted-foreground")}>
                        <span className="sr-only">{row.ok ? "Present: " : "Not yet: "}</span>
                        {row.label}
                      </span>
                      <span className={cn("ml-auto shrink-0 text-xs font-medium", row.ok ? "text-verify" : "text-muted-foreground")} aria-hidden>
                        {row.ok ? "Present" : "Not yet"}
                      </span>
                    </li>
                  ))}
                </ul>
                {trustPartial ? (
                  <SectionUnavailable
                    quiet
                    what="some of this evidence, so a check marked Not yet may be on file"
                    className="mt-3 border-t border-border pt-3"
                  />
                ) : null}
                {trust.insufficient && !trustPartial ? (
                  <p className="mt-3 rounded-md bg-surface-muted px-3 py-2 text-sm text-muted-foreground">
                    Not enough labelled evidence yet.
                  </p>
                ) : null}
              </>
            )}
          </section>

          <section className="rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-xs)]" aria-labelledby="service-capacity">
            <h2 id="service-capacity" className="type-card">Delivery capacity</h2>
            {hasCapacity ? (
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div className="col-span-2 rounded-md bg-surface-muted p-3">
                  <dt className="text-muted-foreground">Current availability</dt>
                  <dd className="mt-0.5 font-semibold text-foreground">
                    {brand.deliverySlots != null
                      ? `${brand.deliverySlots} delivery ${brand.deliverySlots === 1 ? "slot" : "slots"} open`
                      : requestsOn
                        ? "Ask the brand"
                        : "Ask the vendor"}
                  </dd>
                </div>
                {brand.designLeadWeeks != null ? (
                  <div className="min-w-0 rounded-md bg-surface-muted p-3">
                    <dt className="text-muted-foreground">Design lead time</dt>
                    <dd className="mt-0.5 font-semibold text-foreground">
                      {brand.designLeadWeeks} {brand.designLeadWeeks === 1 ? "week" : "weeks"}
                    </dd>
                  </div>
                ) : null}
                {brand.activeCities != null ? (
                  <div className="min-w-0 rounded-md bg-surface-muted p-3">
                    <dt className="text-muted-foreground">Active teams</dt>
                    <dd className="mt-0.5 font-semibold text-foreground">
                      {brand.activeCities} {brand.activeCities === 1 ? "city" : "cities"}
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : (
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {requestsOn
                  ? "This brand has not published delivery capacity yet. Ask about current slots in a request."
                  : "This brand has not published delivery capacity yet. Ask about current slots when you request them."}
              </p>
            )}
          </section>

          {showPulse ? (
            <section className="rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-xs)]" aria-labelledby="service-ai-pulse">
              {pulse.state === "operator_note" ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 id="service-ai-pulse" className="type-card">A note from the Tatva team</h2>
                    <IdentitiChip>{pulse.sourceLabel}</IdentitiChip>
                  </div>
                  <p className="mt-3 text-[15px] leading-7 text-text-secondary">{pulse.summary}</p>
                  <p className="type-meta mt-2">{operatorNoteFootnote(pulse.summary, pulse.writtenOn)}</p>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 id="service-ai-pulse" className="inline-flex items-center gap-1.5 type-card text-brand">
                      <Sparkles className="size-4" aria-hidden />
                      AI review pulse
                    </h2>
                    <IdentitiChip active>{pulse.sourceLabel}</IdentitiChip>
                  </div>
                  {pulse.state === "ai" ? (
                    <>
                      <p className="mt-3 text-[15px] leading-7 text-text-secondary">{pulse.summary}</p>
                      <p className="type-meta mt-2">
                        AI-generated summary of {pulse.sourceCount} linked {pulse.sourceCount === 1 ? "source" : "sources"}.
                      </p>
                      <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-4">
                        {pulse.sentimentPct != null ? (
                          <div className="min-w-0">
                            <dt className="type-micro">Positive</dt>
                            <dd className="mt-1 text-base font-semibold tabular-nums">{pulse.sentimentPct}%</dd>
                          </div>
                        ) : null}
                        <div className="min-w-0">
                          <dt className="type-micro">Sources</dt>
                          <dd className="mt-1 text-base font-semibold tabular-nums">{pulse.sourceCount}</dd>
                        </div>
                        {pulse.confidenceLabel ? (
                          <div className="min-w-0">
                            <dt className="type-micro">Confidence</dt>
                            <dd className="mt-1 break-words text-base font-semibold">{pulse.confidenceLabel}</dd>
                          </div>
                        ) : null}
                      </dl>
                      <Link
                        href={pulse.sourceHref || `/forum/go/service_brand/${brand.id}`}
                        className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline sm:min-h-0"
                      >
                        Read what people said
                        <ArrowRight className="size-4" aria-hidden />
                      </Link>
                    </>
                  ) : (
                    <p className="mt-3 text-sm leading-6 text-muted-foreground">
                      The review summary could not be loaded just now. Reload the page to try again.
                    </p>
                  )}
                </>
              )}
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );

  return (
    <>
      {page}
      {/* After the page, not its last child: there the fixed bar gave the last section a space-y margin before the ad. */}
      {showBar ? (
        <BrandContactBar watch={actionsRef} name={brand.name} logoPath={brand.logoPath} detail={brand.categoryLabel ?? brand.city}>
          {requestAction("h-11 shrink-0 px-4 sm:h-11 sm:px-4", true)}
        </BrandContactBar>
      ) : null}
    </>
  );
}
