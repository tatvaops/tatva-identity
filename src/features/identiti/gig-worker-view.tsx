import type { ReactNode } from "react";
import Link from "next/link";
import { BadgeCheck, Camera, Clock, HardHat, Languages, MapPin, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/states/empty-state";
import { InitialsAvatar } from "@/components/identity/visuals";
import { AvailabilityBadge } from "@/components/identity/verification";
import { EndorsementQuote } from "@/features/identiti/endorsement-quote";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { IdentitiNetworkBar } from "@/features/identiti/identiti-network-bar";
import { DirectoryList, DirectoryListItem, DirectoryMeta } from "@/components/cards/directory-list";
import {
  ActionRow,
  EvidenceChips,
  EvidenceStrip,
  FactList,
  IdentitiSection,
  IdentityHeader,
  MetaLine,
  ReadableText,
  visibleAbout,
} from "@/features/identiti/identiti-chrome";
import { RecommendForm } from "@/features/profile/recommend-form";
import { ProfileShareButton } from "@/features/profile/profile-share";
import { ProfileCompletenessMeter } from "@/features/profile/profile-completeness";
import { ProfileAudiencePreview } from "@/features/profile/profile-audience-preview";
import { ProfileExperienceTimeline } from "@/features/profile/profile-experience-timeline";
import { ProfileSkillsGrouped } from "@/features/profile/profile-skills-grouped";
import { ProfilePrintSheet } from "@/features/profile/profile-print-sheet";
import { ProfilePrintButton } from "@/features/profile/profile-print-portal";
import { availabilityLabel, isOpenToWork } from "@/lib/domain/availability";
import { showAvailability, viewerFromNetwork } from "@/lib/domain/visibility";
import type { Experience, Post, ProfileService, ProfileSkill, PublicProfile, RecommendationRow } from "@/lib/types/identity";
import { isDemoRecordId, noChecksLabel } from "@/lib/domain/demo";
import { SKILL_LEVEL_LABEL } from "@/lib/domain/verification";
import { cn } from "@/lib/utils";
import { personMessageHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { PRO_HERO_SENTINEL_ID } from "@/lib/domain/pro-ui-hero";
import { passportEditHref } from "@/lib/domain/passport-links";
import { publicHandleLabel } from "@/lib/domain/public-handle";
import { OPERATOR_NAME } from "@/lib/trust/content";
import { ProHireBar } from "@/features/identiti/pro-hire-bar";
import { isFeatureEnabled } from "@/lib/features/flags";
import { ProWorkGallery } from "@/features/identiti/pro-work-gallery";
import { ConfirmationLines } from "@/features/confirmations/confirmation-lines";
import type { PublicConfirmationMap } from "@/lib/domain/work-confirmation";
import { ProfileSignInCta } from "@/features/profile/profile-sign-in-cta";
import { SectionLoadNotice } from "@/features/profile/section-load-notice";
import { anySectionFailed, failedSectionNames, showEmptySection } from "@/features/profile/section-load";
import { EvidenceIncompleteNote, ProfileSectionAnchor } from "@/features/profile/section-load-parts";
import { PassportSummaryPanel } from "@/features/profile/passport-summary";
import { PersonPassportActions } from "@/features/profile/person-passport-actions";
import { PersonPassportHeader } from "@/features/profile/person-passport-header";
import { ProfileSectionRail } from "@/features/profile/profile-section-rail";
import {
  PROFILE_PASSPORT_SUMMARY_KEY,
  buildPassportSummary,
  experienceFact,
  firstNameOf,
  sectionLinks,
  type GlanceRow,
} from "@/features/profile/passport-summary-model";

/** Sections whose read failed. Each renders a "couldn't load" notice, never an empty state. */
export type GigWorkerFailedSections = Partial<
  Record<"portfolio" | "reviews" | "facts" | "experiences" | "posts" | "skills" | "services" | "recommendations", boolean>
>;

type PortfolioItem = {
  id: string;
  kind: string;
  image_url: string;
  caption: string | null;
  work_category: string | null;
  location: string | null;
  product_used: string | null;
  supervisor_verified: boolean;
  brand_verified: boolean;
  project?: { slug: string; name: string } | null;
};

type SupervisorReview = {
  id: string;
  reviewer_name: string;
  reviewer_designation: string | null;
  company_name: string | null;
  quality_rating: number | null;
  body: string | null;
  verified_relationship: boolean;
};

type SkillFact = {
  id: string;
  skill_name: string;
  proficiency: string | null;
  years_experience: number | null;
  verified_projects: number;
  tools_owned: string[];
};

function formatPostDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export async function GigWorkerView({
  profile,
  portfolio,
  reviews,
  facts,
  experiences,
  posts = [],
  skills = [],
  services = [],
  recommendations = [],
  connectionState = "connect",
  following = false,
  signedIn = false,
  isOwner = false,
  isRecruiter = false,
  saved = false,
  blocked = false,
  muted = false,
  failed = {},
  confirmations = null,
  contactAction,
  glanceRows = [],
}: {
  profile: PublicProfile;
  portfolio: PortfolioItem[];
  reviews: SupervisorReview[];
  facts: SkillFact[];
  experiences: Experience[];
  posts?: Post[];
  skills?: ProfileSkill[];
  services?: ProfileService[];
  recommendations?: RecommendationRow[];
  connectionState?: "connect" | "pending" | "incoming" | "connected";
  following?: boolean;
  signedIn?: boolean;
  isOwner?: boolean;
  isRecruiter?: boolean;
  saved?: boolean;
  blocked?: boolean;
  muted?: boolean;
  failed?: GigWorkerFailedSections;
  /**
   * Work confirmations by link: "Confirmed by <name>" lines per role and per photo id.
   * Null while that feature is off or not migrated; the page then reads exactly as before.
   */
  confirmations?: { roles: PublicConfirmationMap; photos: PublicConfirmationMap } | null;
  /**
   * Another way to get in touch (for example a callback request), shown to visitors right
   * after Message. In the earlier layout it is a direct child of the action row.
   */
  contactAction?: ReactNode;
  /** Extra "At a glance" rows (for example a reply time). */
  glanceRows?: readonly GlanceRow[];
}) {
  const viewer = viewerFromNetwork({ isOwner, connectionState, isRecruiter });
  const availability = showAvailability(profile, viewer) ? availabilityLabel(profile.availabilityStatus) : null;
  // "Not looking" is a fact, kept in At a glance, but not a headline badge for visitors.
  const headlineAvailability = availability && (isOwner || profile.availabilityStatus !== "not_looking") ? availability : null;
  const showEmpty = showEmptySection(isOwner);
  // A failed read means the counts and the owner's checklist would be wrong: hold them back.
  const incomplete = anySectionFailed(failed);
  // The printed one-pager and the header strip each name the failed sections they draw on.
  const printMissing = failedSectionNames(failed, { experiences: "work history", skills: "skills" });
  const evidenceMissing = failedSectionNames(failed, { portfolio: "work photos", reviews: "supervisor reviews" });
  const hasTrustLabel = profile.tradeVerified || profile.identityVerified;
  const publicHref = personPublicHref(profile.handle, profile.occupationMode);
  const about = visibleAbout(profile.about);
  const firstName = profile.fullName.split(" ")[0] || profile.fullName;
  // A visitor to a passport with nothing public yet gets one calm line, not a stack of empty boxes.
  const quiet =
    !isOwner &&
    !signedIn &&
    !incomplete &&
    !about &&
    portfolio.length + facts.length + reviews.length + experiences.length + skills.length + services.length + recommendations.length + posts.length === 0;
  const rated = reviews.filter((item) => item.quality_rating != null);
  const rating = rated.reduce((sum, item) => sum + (item.quality_rating ?? 0), 0) / Math.max(1, rated.length);
  const hasRating = rated.length > 0;
  const [featuredReview, ...otherReviews] = reviews;
  const cover = profile.coverPath || portfolio[0]?.image_url;
  const trade = profile.preferredRoles[0] ?? profile.classification ?? null;
  const verifiedPhotos = portfolio.filter((item) => item.supervisor_verified || item.brand_verified).length;
  // The bar is client-gated by the same flag; reserve its space only when it can actually render.
  const showHireBar = !isOwner && !blocked && (await isFeatureEnabled("posting-pro-hire-bar"));
  // The passport summary layout. Off: the earlier header, evidence strip and At a glance card.
  const summaryLayout = await isFeatureEnabled(PROFILE_PASSPORT_SUMMARY_KEY);

  /* ------------------------------------------------------------------ sections */
  // Shared by both layouts. The ids are the targets of the summary links and the rail.

  const portfolioSection = (
    <ProfileSectionAnchor name="portfolio" id="work-photos">
      {failed.portfolio ? (
        <IdentitiSection boxed eyebrow="Portfolio" title="Completed work">
          <SectionLoadNotice what="work photos" />
        </IdentitiSection>
      ) : portfolio.length > 0 ? (
        <IdentitiSection
          boxed
          eyebrow="Portfolio"
          title="Completed work"
          description="Supervisor- and brand-verified photos are labelled. Every other photo is claimed by the worker."
        >
          <ProWorkGallery
            items={confirmations ? portfolio.map((item) => ({ ...item, confirmations: confirmations.photos[item.id] })) : portfolio}
          />
        </IdentitiSection>
      ) : showEmpty ? (
        <IdentitiSection boxed eyebrow="Portfolio" title="Completed work">
          <EmptyState
            title="No public work photos yet"
            body="Add finished-work photos from your passport. They stay claimed until a supervisor or brand verifies them. Only you see this."
            action={
              <Link href={passportEditHref("evidence")} className="text-sm font-medium text-brand hover:underline">
                Upload work photos
              </Link>
            }
          />
        </IdentitiSection>
      ) : null}
    </ProfileSectionAnchor>
  );

  const aboutSection = about ? (
    <IdentitiSection boxed id="about" eyebrow="About" title={`About ${firstName}`}>
      <ReadableText>{about}</ReadableText>
    </IdentitiSection>
  ) : null;

  const factsSection = (
    <ProfileSectionAnchor name="facts" id="on-site">
      {failed.facts ? (
        <IdentitiSection boxed eyebrow="Skill passport" title="What they can do on site">
          <SectionLoadNotice what="skill passport details" />
        </IdentitiSection>
      ) : facts.length > 0 ? (
        <IdentitiSection boxed eyebrow="Skill passport" title="What they can do on site">
          <DirectoryList>
            {facts.map((fact) => (
              <DirectoryListItem key={fact.id}>
                <div className="flex min-h-[4.25rem] min-w-0 items-start gap-3 px-3.5 py-3 sm:px-4 sm:py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="type-card break-words">{fact.skill_name}</p>
                    {fact.verified_projects ? (
                      <p className="mt-0.5 text-sm font-medium text-verify">
                        {fact.verified_projects} verified {fact.verified_projects === 1 ? "project" : "projects"}
                      </p>
                    ) : fact.proficiency ? (
                      <p className="mt-0.5 text-sm text-text-secondary">{fact.proficiency}</p>
                    ) : null}
                    {fact.tools_owned.length > 0 ? <DirectoryMeta items={[`Tools: ${fact.tools_owned.join(", ")}`]} /> : null}
                  </div>
                  {fact.years_experience != null ? (
                    <span className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">{fact.years_experience} yrs</span>
                  ) : null}
                </div>
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </IdentitiSection>
      ) : null}
    </ProfileSectionAnchor>
  );

  const reviewsSection = (
    <ProfileSectionAnchor name="reviews" id="reviews">
      {failed.reviews ? (
        <IdentitiSection boxed eyebrow="On-site feedback" title="Supervisor reviews">
          <SectionLoadNotice what="supervisor reviews" />
        </IdentitiSection>
      ) : featuredReview ? (
        <IdentitiSection boxed eyebrow="On-site feedback" title="Supervisor reviews">
          <figure className="rounded-lg border border-border p-4 sm:p-4">
            {featuredReview.body ? (
              <blockquote className="text-[15px] leading-7 text-text-secondary sm:text-base">“{featuredReview.body}”</blockquote>
            ) : null}
            <figcaption className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="type-card">{featuredReview.reviewer_name}</span>
              {featuredReview.reviewer_designation || featuredReview.company_name ? (
                <span className="text-sm text-muted-foreground">
                  {[featuredReview.reviewer_designation, featuredReview.company_name].filter(Boolean).join(" · ")}
                </span>
              ) : null}
              {featuredReview.quality_rating != null ? <Badge variant="outline">Quality {featuredReview.quality_rating}/5</Badge> : null}
              {featuredReview.verified_relationship ? <Badge variant="verify">Verified relationship</Badge> : null}
            </figcaption>
          </figure>
          {otherReviews.length > 0 ? (
            <DirectoryList className="mt-3">
              {otherReviews.map((review) => (
                <DirectoryListItem key={review.id}>
                  <figure className="flex min-w-0 flex-col gap-2 px-3.5 py-3 sm:px-4 sm:py-3.5">
                    {review.body ? <blockquote className="line-clamp-3 text-sm leading-6 text-text-secondary">“{review.body}”</blockquote> : null}
                    <figcaption className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">{review.reviewer_name}</span>
                      {review.quality_rating != null ? <Badge variant="outline">Quality {review.quality_rating}/5</Badge> : null}
                      {review.verified_relationship ? <Badge variant="verify">Verified relationship</Badge> : null}
                    </figcaption>
                  </figure>
                </DirectoryListItem>
              ))}
            </DirectoryList>
          ) : null}
        </IdentitiSection>
      ) : null}
    </ProfileSectionAnchor>
  );

  const experienceSection = (
    <ProfileSectionAnchor name="experiences" id="experience">
      {failed.experiences ? (
        <IdentitiSection boxed eyebrow="Career" title="Work history">
          <SectionLoadNotice what="work history" />
        </IdentitiSection>
      ) : (
        <ProfileExperienceTimeline
          experiences={experiences}
          isOwner={isOwner}
          confirmations={confirmations?.roles}
          fallback={
            experiences.length > 0 ? (
              <IdentitiSection boxed eyebrow="Career" title="Employment">
                <ol className="relative ml-1.5 space-y-4 border-l border-border pl-5 sm:space-y-5 sm:pl-6">
                  {experiences.map((item) => (
                    <li key={item.id} className="relative min-w-0">
                      <span
                        className={
                          item.source === "organisation_verified"
                            ? "absolute -left-[30px] top-1.5 size-2.5 rounded-full bg-verify ring-4 ring-white"
                            : "absolute -left-[30px] top-1.5 size-2.5 rounded-full border-2 border-border-strong bg-white ring-4 ring-white"
                        }
                        aria-hidden
                      />
                      <p className="type-card break-words">{item.title}</p>
                      <p className="text-sm text-text-secondary">{item.organisationNameText}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <span>{[item.startDate, item.endDate ?? "Present"].filter(Boolean).join(" – ")}</span>
                        {item.source === "organisation_verified" ? (
                          <Badge variant="verify">Employer confirmed</Badge>
                        ) : (
                          <Badge variant="muted">Self declared</Badge>
                        )}
                      </p>
                      <ConfirmationLines confirmations={confirmations?.roles[item.id]} />
                    </li>
                  ))}
                </ol>
              </IdentitiSection>
            ) : null
          }
        />
      )}
    </ProfileSectionAnchor>
  );

  const skillsSection = (
    <ProfileSectionAnchor name="skills" id="skills">
      {failed.skills ? (
        <IdentitiSection boxed eyebrow="Expertise" title="Skills">
          <SectionLoadNotice what="skills" />
        </IdentitiSection>
      ) : (
        <ProfileSkillsGrouped
          skills={skills}
          isOwner={isOwner}
          canEndorse={signedIn && !isOwner}
          fallback={
            skills.length > 0 ? (
              <IdentitiSection boxed eyebrow="Expertise" title="Listed skills" description="Each skill shows how it was evidenced.">
                <ul className="flex flex-wrap gap-2">
                  {skills.map((skill) => (
                    <li key={skill.id} className="rounded-md border border-border bg-white px-3 py-2">
                      <p className="text-sm font-medium text-foreground">{skill.skillName}</p>
                      <p className="text-[11px] text-muted-foreground">{SKILL_LEVEL_LABEL[skill.verificationLevel]}</p>
                    </li>
                  ))}
                </ul>
              </IdentitiSection>
            ) : null
          }
        />
      )}
    </ProfileSectionAnchor>
  );

  const servicesSection = (
    <ProfileSectionAnchor name="services" id="services">
      {failed.services ? (
        <IdentitiSection boxed eyebrow="What they offer" title="Services">
          <SectionLoadNotice what="services" />
        </IdentitiSection>
      ) : services.length > 0 ? (
        <IdentitiSection boxed eyebrow="What they offer" title="Services">
          <DirectoryList>
            {services.map((service) => (
              <DirectoryListItem key={service.id}>
                <div className="flex min-h-[4.25rem] min-w-0 flex-col justify-center gap-0.5 px-3.5 py-3 sm:px-4 sm:py-3.5">
                  <p className="type-card break-words">{service.name}</p>
                  {service.description ? <p className="line-clamp-2 text-sm text-text-secondary">{service.description}</p> : null}
                </div>
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </IdentitiSection>
      ) : null}
    </ProfileSectionAnchor>
  );

  // The section keeps id="recommendations": notifications and requests link to it.
  const recommendationsSection = (
    <ProfileSectionAnchor name="recommendations">
      {failed.recommendations ? (
        <IdentitiSection id="recommendations" boxed eyebrow="Peers" title="Peer endorsements">
          <SectionLoadNotice what="peer endorsements" />
        </IdentitiSection>
      ) : recommendations.length > 0 || (signedIn && !isOwner) ? (
        <IdentitiSection id="recommendations" boxed eyebrow="Peers" title="Peer endorsements">
          <div className="space-y-3">
            {recommendations.map((item) => (
              <EndorsementQuote key={item.id} item={item} relationshipFallback="Peer" />
            ))}
            {recommendations.length === 0 ? (
              <p className="text-sm text-muted-foreground">No endorsements yet. If you have worked with this person, you can write the first one.</p>
            ) : null}
            {signedIn && !isOwner ? <RecommendForm toProfileId={profile.id} /> : null}
          </div>
        </IdentitiSection>
      ) : null}
    </ProfileSectionAnchor>
  );

  const postsSection = (
    <ProfileSectionAnchor name="posts" id="posts">
      {failed.posts ? (
        <IdentitiSection boxed eyebrow="Activity" title="Recent posts">
          <SectionLoadNotice what="recent posts" />
        </IdentitiSection>
      ) : posts.length > 0 || showEmpty ? (
        <IdentitiSection boxed eyebrow="Activity" title="Recent posts">
          {posts.length === 0 ? (
            <EmptyState title="No public posts yet" body="Your feed updates appear here once published. Only you see this." />
          ) : (
            <ul className="divide-y divide-border">
              {posts.slice(0, 6).map((post) => {
                const date = formatPostDate(post.createdAt);
                return (
                  <li key={post.id} className="py-4 first:pt-0 last:pb-0">
                    <p className="whitespace-pre-line break-words text-sm leading-6 text-text-secondary">{post.body}</p>
                    {date ? (
                      <time dateTime={post.createdAt} className="type-meta mt-2 block">
                        {date}
                      </time>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </IdentitiSection>
      ) : null}
    </ProfileSectionAnchor>
  );

  const ownerPanels = (
    <>
      <ProfileCompletenessMeter
        isOwner={isOwner && !incomplete}
        profile={profile}
        skillCount={skills.length}
        experienceCount={experiences.length}
        projectCount={portfolio.length}
        credentialCount={0}
        educationCount={0}
        recommendationCount={recommendations.length}
        // This page loads work photos, not projects, certifications or education:
        // only count what is really known here, and say what the photo item measures.
        omit={["credentials", "education"]}
        overrides={{
          projects: {
            label: "A work photo",
            cta: "Upload a work photo",
            why: "Photos of finished work are evidence. A profile without work is only a claim.",
            href: passportEditHref("evidence"),
          },
        }}
      />
      {isOwner ? <ProfileAudiencePreview profile={profile} isOwner={isOwner} /> : null}
    </>
  );

  const quietNote = quiet ? (
    <EmptyState
      title={`${firstName} has not added public work details yet`}
      body="Work photos, roles and skills appear here once they are added. Verified items are always labelled."
    />
  ) : null;

  const proofGuide = (
    <section className="rounded-lg border border-border bg-white p-4 sm:p-4" aria-labelledby="gig-proof-guide">
      <h2 id="gig-proof-guide" className="type-card">How to read this passport</h2>
      <ul className="mt-3 space-y-2.5 text-sm leading-6 text-text-secondary">
        <li className="flex gap-2">
          <BadgeCheck className="mt-1 size-4 shrink-0 text-verify" aria-hidden />
          <span>
            <strong className="font-medium text-foreground">Verified</strong> photos were checked by a site supervisor or the product brand.
          </span>
        </li>
        <li className="flex gap-2">
          <Camera className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span>
            <strong className="font-medium text-foreground">Claimed</strong> photos are added by the worker and not yet checked.
          </span>
        </li>
        {confirmations ? (
          <li className="flex gap-2">
            <UserCheck className="mt-1 size-4 shrink-0 text-brand" aria-hidden />
            <span>
              <strong className="font-medium text-foreground">Confirmed by</strong> a named member who signed in and
              confirmed the work. It is their statement, not a site or brand check.
            </span>
          </li>
        ) : null}
      </ul>
      <Link
        href={`/passport/${profile.handle}`}
        className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0"
      >
        Open skill passport
      </Link>
    </section>
  );

  const hireBar = showHireBar ? (
    <ProHireBar
      profileId={profile.id}
      name={profile.fullName}
      avatarPath={profile.avatarPath}
      status={availability ?? trade ?? profile.city}
      open={availability != null && isOpenToWork(profile.availabilityStatus)}
      messageHref={personMessageHref(profile.id, signedIn, publicHref)}
      signedIn={signedIn}
    />
  ) : null;

  const avatar = (
    <InitialsAvatar
      initials={initialsFromName(profile.fullName)}
      hue={hueFromId(profile.id)}
      size={88}
      src={profile.avatarPath}
      className="ring-4 ring-white shadow-sm"
    />
  );

  if (summaryLayout) {
    const first = firstNameOf(profile.fullName);
    const experience = experienceFact({ roles: failed.experiences ? null : experiences, statedYears: profile.yearsExperience });
    // Only confirmations shown on this page count: per role in the work history, per work photo.
    const confirmationCount = confirmations
      ? experiences.reduce((sum, item) => sum + (confirmations.roles[item.id]?.length ?? 0), 0) +
        portfolio.reduce((sum, item) => sum + (confirmations.photos[item.id]?.length ?? 0), 0)
      : undefined;
    const summary = buildPassportSummary({
      profileId: profile.id,
      firstName: first,
      checks: { identity: profile.identityVerified, employment: profile.employmentVerified, trade: profile.tradeVerified },
      operatorName: OPERATOR_NAME,
      roles: failed.experiences ? null : experiences,
      skills: failed.skills ? null : skills,
      photos: failed.portfolio ? null : portfolio,
      reviews: failed.reviews ? null : reviews.length,
      endorsements: failed.recommendations ? null : recommendations.length,
      confirmations: confirmationCount,
      // Links only to sections that render for every viewer when they have rows.
      anchors: {
        photos: portfolio.length > 0 ? "#work-photos" : undefined,
        roles: experiences.length > 0 ? "#experience" : undefined,
        skills: skills.length > 0 ? "#skills" : undefined,
        reviews: reviews.length > 0 ? "#reviews" : undefined,
        endorsements: recommendations.length > 0 ? "#recommendations" : undefined,
      },
    });
    const requestCheck = isOwner ? (
      <Link href={passportEditHref("verification")} className="hit-area text-sm font-medium text-brand underline-offset-4 hover:underline">
        Request a check
      </Link>
    ) : null;
    const navLinks = sectionLinks([
      { id: "work-photos", label: "Work photos", show: Boolean(failed.portfolio) || portfolio.length > 0 || showEmpty },
      { id: "about", label: "About", show: Boolean(aboutSection) },
      { id: "on-site", label: "On site", show: Boolean(failed.facts) || facts.length > 0 },
      { id: "reviews", label: "Supervisor reviews", show: Boolean(failed.reviews) || reviews.length > 0 },
      { id: "experience", label: "Work history", show: Boolean(failed.experiences) || experiences.length > 0 },
      { id: "skills", label: "Skills", show: Boolean(failed.skills) || skills.length > 0 },
      { id: "services", label: "Services", show: Boolean(failed.services) || services.length > 0 },
      {
        id: "recommendations",
        label: "Endorsements",
        show: Boolean(failed.recommendations) || recommendations.length > 0 || (signedIn && !isOwner),
      },
      { id: "posts", label: "Posts", show: Boolean(failed.posts) || posts.length > 0 || showEmpty },
    ]);
    // The header carries trade, city, experience, handle and languages; the card keeps the rest.
    const glance: GlanceRow[] = [
      {
        label: "Supervisor rating",
        value: hasRating ? `${rating.toFixed(1)}/5 · average of ${rated.length} rated ${rated.length === 1 ? "review" : "reviews"}` : null,
      },
      {
        label: "Stated experience",
        value:
          experience?.basis === "roles" && profile.yearsExperience
            ? `${profile.yearsExperience} ${profile.yearsExperience === 1 ? "yr" : "yrs"} (self declared)`
            : null,
      },
      { label: "Availability", value: availability && !headlineAvailability ? availability : null },
      ...glanceRows,
    ];
    const hasGlanceRows = glance.some((row) => Boolean(row.value));

    return (
      <div className={cn("content-wrap pb-8 sm:pb-10", showHireBar && "pb-28 sm:pb-28 md:pb-10")}>
        <ProfilePrintSheet profile={profile} experiences={experiences} skills={skills} incompleteSections={printMissing} />
        <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-4 sm:space-y-5">
            <PersonPassportHeader
              // A personal cover stays slim; without one, the first work photo is shown as evidence.
              cover={profile.coverPath ? { src: profile.coverPath, kind: "personal" } : cover ? { src: cover, kind: "work" } : null}
              avatar={avatar}
              eyebrow="Gig worker"
              demoId={profile.id}
              name={profile.fullName}
              headline={profile.headline}
              status={headlineAvailability ? <AvailabilityBadge status={profile.availabilityStatus} size="md" /> : null}
              facts={
                <MetaLine
                  items={[
                    { key: "trade", icon: <HardHat />, content: trade },
                    { key: "experience", icon: <Clock />, content: experience?.text },
                  ]}
                />
              }
              idLine={
                <MetaLine
                  items={[
                    { key: "handle", content: publicHandleLabel(profile.handle) },
                    { key: "city", icon: <MapPin />, content: profile.city },
                    { key: "languages", icon: <Languages />, content: profile.languages.length > 0 ? profile.languages.join(", ") : null },
                  ]}
                />
              }
              summary={<PassportSummaryPanel summary={summary} headingId="passport-summary-header" verifiedAction={requestCheck} />}
              summaryClassName="lg:hidden"
              actions={
                <PersonPassportActions
                  profile={profile}
                  firstName={first}
                  signedIn={signedIn}
                  isOwner={isOwner}
                  connectionState={connectionState}
                  following={following}
                  saved={saved}
                  blocked={blocked}
                  muted={muted}
                  passportLabel="Open skill passport"
                  contactAction={contactAction}
                />
              }
              afterActions={
                // The phone hire bar appears once these actions have scrolled away.
                <span id={PRO_HERO_SENTINEL_ID} aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-px" />
              }
            />
            <div className="min-w-0 space-y-4 sm:space-y-5">
              {ownerPanels}
              {portfolioSection}
              {aboutSection}
              {factsSection}
              {reviewsSection}
              {experienceSection}
              {skillsSection}
              {servicesSection}
              {recommendationsSection}
              {postsSection}
              {quietNote}
            </div>
          </div>

          <aside className="min-w-0 space-y-4 sm:space-y-5 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:overscroll-contain lg:p-0.5">
            <PassportSummaryPanel
              summary={summary}
              variant="card"
              headingId="passport-summary-rail"
              verifiedAction={requestCheck}
              className="hidden lg:block"
            />
            {navLinks.length > 1 ? (
              <div className="hidden lg:block">
                <ProfileSectionRail sections={navLinks} />
              </div>
            ) : null}
            {hasGlanceRows ? (
              <section className="rounded-lg border border-border bg-white p-4 sm:p-4" aria-labelledby="gig-glance">
                <h2 id="gig-glance" className="type-micro">At a glance</h2>
                <div className="mt-3">
                  <FactList rows={glance} />
                </div>
              </section>
            ) : null}
            {proofGuide}
          </aside>
        </div>
        {hireBar}
      </div>
    );
  }

  return (
    <div className={cn("content-wrap space-y-4 pb-8 sm:space-y-5 sm:pb-10", showHireBar && "pb-28 sm:pb-28 md:pb-10")}>
      <ProfilePrintSheet profile={profile} experiences={experiences} skills={skills} incompleteSections={printMissing} />
      <IdentityHeader
        cover={cover}
        demoId={profile.id}
        eyebrow="Gig worker"
        title={profile.fullName}
        avatar={avatar}
        headline={profile.headline}
        meta={
          <MetaLine
            items={[
              { key: "trade", icon: <HardHat />, content: trade },
              { key: "city", icon: <MapPin />, content: profile.city },
            ]}
          />
        }
        evidence={
          // Visitors see trust labels that exist; only the owner is told none are on file yet.
          // A demonstration record says why it has none.
          !isOwner && !hasTrustLabel && !headlineAvailability && !isDemoRecordId(profile.id) ? null : (
            <EvidenceChips
              emptyLabel={noChecksLabel(profile.id, "Trade and identity not verified yet")}
              items={[
                { key: "trade", label: "Verified trade", show: profile.tradeVerified },
                { key: "identity", label: "Verified identity", show: profile.identityVerified },
              ]}
              extra={
                // Availability is a brand or neutral chip with a status dot; green stays for completed checks.
                headlineAvailability ? <AvailabilityBadge status={profile.availabilityStatus} size="md" /> : null
              }
            />
          )
        }
        actions={
          <ActionRow>
            {signedIn || isOwner ? (
              <IdentitiNetworkBar
                profile={profile}
                connectionState={connectionState}
                following={following}
                signedIn={signedIn}
                isOwner={isOwner}
                saved={saved}
                blocked={blocked}
                muted={muted}
              />
            ) : (
              <ProfileSignInCta profileId={profile.id} returnTo={publicHref} />
            )}
            {isOwner ? null : contactAction}
            {isOwner ? (
              <Button asChild className="col-span-2 sm:col-span-1">
                <Link href="/passport">Edit passport</Link>
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <Link href={`/passport/${profile.handle}`}>Skill passport</Link>
            </Button>
            <ProfileShareButton
              handle={profile.handle}
              occupationMode={profile.occupationMode}
              name={profile.fullName}
              contact={profile}
              owner={isOwner}
              includePrint={!signedIn || isOwner}
            />
            {/* Signed-in visitors keep an even row of six; everyone else prints from the share sheet. */}
            {signedIn && !isOwner ? <ProfilePrintButton /> : null}
          </ActionRow>
        }
        footer={
          <>
            <EvidenceStrip
              label="Work evidence"
              items={[
                { label: "Trade", value: trade },
                { label: "Work photos", value: portfolio.length ? String(portfolio.length) : null },
                {
                  label: "Verified photos",
                  value: verifiedPhotos ? String(verifiedPhotos) : null,
                  hint: "Supervisor or brand checked",
                },
                hasRating
                  ? {
                      label: "Supervisor rating",
                      value: `${rating.toFixed(1)}/5`,
                      hint: `Average of ${rated.length} rated ${rated.length === 1 ? "review" : "reviews"}`,
                    }
                  : { label: "Supervisor reviews", value: reviews.length ? String(reviews.length) : null },
              ]}
            />
            {/* Figures from a failed read are absent above (their lists are empty); say so. */}
            <EvidenceIncompleteNote names={evidenceMissing} />
          </>
        }
      />

      <div className="relative grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <span id={PRO_HERO_SENTINEL_ID} aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px" />
        <div className="min-w-0 space-y-4 sm:space-y-5">
          {ownerPanels}
          {portfolioSection}
          {aboutSection}
          {factsSection}
          {reviewsSection}
          {experienceSection}
          {skillsSection}
          {servicesSection}
          {recommendationsSection}
          {postsSection}
          {quietNote}
        </div>

        <aside className="min-w-0 space-y-4 sm:space-y-5 lg:sticky lg:top-20">
          {trade || profile.city || availability || profile.languages.length > 0 || glanceRows.some((row) => Boolean(row.value)) ? (
            <section className="rounded-lg border border-border bg-white p-4 sm:p-4" aria-labelledby="gig-glance">
              <h2 id="gig-glance" className="type-micro">At a glance</h2>
              <div className="mt-3">
                <FactList
                  rows={[
                    { label: "Trade", value: trade },
                    { label: "Based in", value: profile.city },
                    { label: "Availability", value: availability },
                    { label: "Languages", value: profile.languages.length > 0 ? profile.languages.join(", ") : null },
                    ...glanceRows,
                  ]}
                />
              </div>
            </section>
          ) : null}
          {proofGuide}
        </aside>
      </div>
      {hireBar}
    </div>
  );
}
