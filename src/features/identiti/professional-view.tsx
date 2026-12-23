import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Briefcase, Building2, Clock, Languages, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/states/empty-state";
import { InitialsAvatar } from "@/components/identity/visuals";
import { AvailabilityBadge } from "@/components/identity/verification";
import { DemoBadge } from "@/components/identity/demo-badge";
import { EndorsementQuote } from "@/features/identiti/endorsement-quote";
import { calculatePassportStrength, hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { isNamedProfile } from "@/lib/domain/unnamed-profile";
import { brandPublicHref, personMessageHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { IdentitiNetworkBar } from "@/features/identiti/identiti-network-bar";
import {
  DirectoryList,
  DirectoryListItem,
  DirectoryMeta,
  DirectoryTrailing,
  DIRECTORY_ROW_LINKED,
  DIRECTORY_TITLE_WRAP,
} from "@/components/cards/directory-list";
import {
  ActionRow,
  EvidenceChips,
  EvidenceStrip,
  FactList,
  IdentitiSection,
  IdentityHeader,
  MediaCardImage,
  MetaLine,
  ReadableText,
  visibleAbout,
} from "@/features/identiti/identiti-chrome";
import { cn } from "@/lib/utils";
import { RecommendForm } from "@/features/profile/recommend-form";
import { ProfileShareButton } from "@/features/profile/profile-share";
import { PassportProgressCard } from "@/features/passport/passport-progress";
import { ProfileAudiencePreview } from "@/features/profile/profile-audience-preview";
import { ProfileExperienceTimeline } from "@/features/profile/profile-experience-timeline";
import { ConfirmationLines } from "@/features/confirmations/confirmation-lines";
import type { PublicConfirmationMap } from "@/lib/domain/work-confirmation";
import { ProfileSkillsGrouped } from "@/features/profile/profile-skills-grouped";
import { ProfilePrintSheet } from "@/features/profile/profile-print-sheet";
import { ProfilePrintButton } from "@/features/profile/profile-print-portal";
import { availabilityLabel, isOpenToWork } from "@/lib/domain/availability";
import { showAvailability, viewerFromNetwork } from "@/lib/domain/visibility";
import type { Experience, Post, ProfileCertification, ProfileEducation, ProfileService, ProfileSkill, PublicProfile, RecommendationRow } from "@/lib/types/identity";
import type { IdentitiBrand, IdentitiProject } from "@/lib/data/identiti";
import { isDemoRecordId, noChecksLabel } from "@/lib/domain/demo";
import { SKILL_LEVEL_LABEL } from "@/lib/domain/verification";
import { professionalTitleLabel } from "@/lib/domain/professional-titles";
import { PRO_HERO_SENTINEL_ID } from "@/lib/domain/pro-ui-hero";
import { passportEditHref } from "@/lib/domain/passport-links";
import { personHandleLabel } from "@/lib/domain/public-handle";
import { CREDENTIAL_STATE_LABEL } from "@/lib/domain/credentials";
import { OPERATOR_NAME } from "@/lib/trust/content";
import { ProHireBar } from "@/features/identiti/pro-hire-bar";
import { isFeatureEnabled } from "@/lib/features/flags";
import { credentialValidity } from "@/lib/domain/profile-durations";
import { ProfileSignInCta } from "@/features/profile/profile-sign-in-cta";
import { SectionLoadNotice } from "@/features/profile/section-load-notice";
import { anySectionFailed, failedSectionNames, showEmptySection } from "@/features/profile/section-load";
import { EvidenceIncompleteNote, ProfileSectionAnchor } from "@/features/profile/section-load-parts";
import { employerCheckIsSeparate, employerLineState, employmentSummary } from "@/features/passport/public-passport-model";
import { PassportSummaryPanel } from "@/features/profile/passport-summary";
import { PersonPassportActions } from "@/features/profile/person-passport-actions";
import { PersonPassportHeader } from "@/features/profile/person-passport-header";
import { ProfileSectionRail } from "@/features/profile/profile-section-rail";
import {
  PROFILE_PASSPORT_SUMMARY_KEY,
  buildPassportSummary,
  credentialStateAt,
  experienceFact,
  firstNameOf,
  sectionLinks,
  type GlanceRow,
} from "@/features/profile/passport-summary-model";

/** Sections whose read failed. Each renders a "couldn't load" notice, never an empty state. */
export type ProfessionalFailedSections = Partial<
  Record<
    "projects" | "experiences" | "certifications" | "recommendations" | "posts" | "skills" | "services" | "education",
    boolean
  >
>;

/** "Valid through Apr 2027" or "Expired Apr 2023", checked against today. */
function validityLabel(expiryDate: string | null) {
  const label = credentialValidity(expiryDate)?.label;
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : null;
}

/** The credential's public state, so a self-declared credential never reads like a checked one. */
function CredentialStateBadge({ credential }: Readonly<{ credential: ProfileCertification }>) {
  const state = credentialStateAt(credential);
  return (
    <Badge
      variant={state === "verified" ? "verify" : state === "expired" || state === "revoked" ? "warning" : "outline"}
      className="shrink-0"
    >
      {CREDENTIAL_STATE_LABEL[state]}
    </Badge>
  );
}

function formatPostDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export async function ProfessionalView({
  profile,
  projects,
  employer,
  experiences,
  certifications,
  recommendations,
  posts = [],
  skills = [],
  services = [],
  education = [],
  connectionState = "connect",
  following = false,
  signedIn = false,
  isOwner = false,
  isRecruiter = false,
  saved = false,
  blocked = false,
  muted = false,
  failed = {},
  roleConfirmations,
  contactAction,
  glanceRows = [],
}: Readonly<{
  profile: PublicProfile;
  projects: IdentitiProject[];
  employer: IdentitiBrand | null;
  experiences: Experience[];
  certifications: ProfileCertification[];
  recommendations: RecommendationRow[];
  posts?: Post[];
  skills?: ProfileSkill[];
  services?: ProfileService[];
  education?: ProfileEducation[];
  connectionState?: "connect" | "pending" | "incoming" | "connected";
  following?: boolean;
  signedIn?: boolean;
  isOwner?: boolean;
  isRecruiter?: boolean;
  saved?: boolean;
  blocked?: boolean;
  muted?: boolean;
  failed?: ProfessionalFailedSections;
  /** "Confirmed by <name>" lines per role id. Absent while work confirmations are off or not migrated. */
  roleConfirmations?: PublicConfirmationMap;
  /**
   * Another way to get in touch (for example a callback request), shown to visitors right
   * after Message. In the earlier layout it is a direct child of the action row.
   */
  contactAction?: ReactNode;
  /** Extra "At a glance" rows (for example a reply time). */
  glanceRows?: readonly GlanceRow[];
}>) {
  const verifiedProjects = projects.filter((project) => project.verified);
  const viewer = viewerFromNetwork({ isOwner, connectionState, isRecruiter });
  const availability = showAvailability(profile, viewer) ? availabilityLabel(profile.availabilityStatus) : null;
  const role = profile.specialisation ?? profile.preferredRoles[0] ?? professionalTitleLabel(profile.professionalTitle);
  const about = visibleAbout(profile.about);
  // "Not looking" is a fact, kept in At a glance, but not a headline badge for visitors.
  const headlineAvailability = availability && (isOwner || profile.availabilityStatus !== "not_looking") ? availability : null;
  const showEmpty = showEmptySection(isOwner);
  // A failed read means the counts and the owner's checklist would be wrong: hold them back.
  const incomplete = anySectionFailed(failed);
  // The printed one-pager and the header strip each name the failed sections they draw on.
  const printMissing = failedSectionNames(failed, {
    experiences: "work history",
    projects: "projects",
    skills: "skills",
    certifications: "credentials",
    education: "education",
  });
  const evidenceMissing = failedSectionNames(failed, {
    projects: "projects",
    experiences: "roles",
    skills: "skills",
    certifications: "credentials",
    recommendations: "endorsements",
  });
  const hasTrustLabel = profile.identityVerified || profile.employmentVerified;
  const publicHref = personPublicHref(profile.handle, profile.occupationMode);
  const hasGlance = Boolean(
    role ||
      profile.city ||
      profile.yearsExperience ||
      employer ||
      availability ||
      profile.languages.length > 0 ||
      profile.industriesServed.length > 0 ||
      glanceRows.some((row) => Boolean(row.value)),
  );
  const firstName = profile.fullName.split(" ")[0] || profile.fullName;
  // A visitor to a passport with nothing public yet gets one calm line, not a stack of empty boxes.
  const quiet =
    !isOwner &&
    !signedIn &&
    !incomplete &&
    !about &&
    projects.length + experiences.length + skills.length + services.length + certifications.length + education.length + recommendations.length + posts.length === 0;
  // The bar is client-gated by the same flag. It keeps its own room at the end of the page
  // (useContactBarRoom), after the ad and the footer, so the page adds no bottom padding for it.
  const showHireBar = !isOwner && !blocked && (await isFeatureEnabled("posting-pro-hire-bar"));
  // The passport summary layout. Off: the earlier header, evidence strip and At a glance card.
  const summaryLayout = await isFeatureEnabled(PROFILE_PASSPORT_SUMMARY_KEY);
  const employerLink = employer ? (
    <Link href={brandPublicHref(employer.passportKind, employer.slug)} className="hit-area font-medium text-brand hover:underline">
      {employer.name}
    </Link>
  ) : null;
  // The current organisation is set by the person. It is shown as listed by the profile unless
  // that organisation confirmed the current role, and never as what the employment check covers.
  // Same rule as the public passport (public-passport-model.ts), so the two pages cannot disagree.
  // With the roles unread it is neither "confirmed" nor "self-listed": the header leaves it out.
  const employerState = employer
    ? employerLineState({ experiences, organisationId: employer.id, rolesFailed: Boolean(failed.experiences) })
    : null;
  const employerSelfListed = employerState === "self_listed";
  const employerUnknown = employerState === "unknown";
  const employmentCheckNamesNoOrganisation =
    (employerSelfListed || employerUnknown) &&
    employerCheckIsSeparate(
      employmentSummary({ employmentVerified: profile.employmentVerified, experiences, failed: Boolean(failed.experiences) }),
    );
  const employerContent = employerUnknown ? null : employerLink && employerSelfListed ? (
    <>
      {employerLink} <span className="text-muted-foreground">(self-listed)</span>
    </>
  ) : (
    employerLink
  );
  const employmentCheckNote =
    employmentCheckNamesNoOrganisation && employer ? (
      <p className="mt-1.5 max-w-[68ch] text-xs leading-5 text-muted-foreground">
        The employment check does not name an organisation. {employer.name} is listed by the profile and is not
        confirmed by that check.
      </p>
    ) : null;
  const worksWith =
    employerLink && (employerSelfListed || employerUnknown) ? (
      <>
        {employerLink}
        <span className="mt-0.5 block text-xs font-normal leading-5 text-muted-foreground">
          {employerUnknown
            ? "Listed by the profile. Whether the organisation confirmed it could not be loaded."
            : "Listed by the profile, not confirmed by the organisation."}
        </span>
      </>
    ) : (
      employerLink
    );

  /* ------------------------------------------------------------------ sections */
  // Shared by both layouts. The ids are the targets of the summary links and the rail.

  const aboutSection = about ? (
    <IdentitiSection boxed id="about" eyebrow="About" title="Professional summary">
      <ReadableText>{about}</ReadableText>
    </IdentitiSection>
  ) : isOwner ? (
    <IdentitiSection boxed id="about" eyebrow="About" title="Professional summary">
      <EmptyState
        title="No summary yet"
        body="A short note on the work you lead and sites you have delivered helps people read your passport. Only you see this."
        action={
          <Link href={passportEditHref("about")} className="text-sm font-medium text-brand hover:underline">
            Write your summary
          </Link>
        }
      />
    </IdentitiSection>
  ) : null;

  const projectsSection = (
    <ProfileSectionAnchor name="projects" id="projects">
      {failed.projects ? (
        <IdentitiSection boxed eyebrow="Work" title="Featured projects">
          <SectionLoadNotice what="projects" />
        </IdentitiSection>
      ) : projects.length > 0 || showEmpty ? (
        <IdentitiSection
          boxed
          eyebrow="Work"
          title="Featured projects"
          description={projects.length > 0 ? "Projects this person opted in to. Verified projects carry their label." : undefined}
        >
          {projects.length === 0 ? (
            <EmptyState
              title="No public projects yet"
              body="Projects appear here when you are named on a project page and opt in. Only you see this."
              action={
                <Link href="/projects" className="text-sm font-medium text-brand hover:underline">
                  Browse projects
                </Link>
              }
            />
          ) : (
            <DirectoryList>
              {projects.map((project) => (
                <DirectoryListItem key={project.id}>
                  <Link href={`/projects/${project.slug}`} className={DIRECTORY_ROW_LINKED}>
                    <div className="size-14 shrink-0 overflow-hidden rounded-md sm:size-16">
                      <MediaCardImage src={project.coverImageUrl} alt={project.name} ratio="aspect-square" />
                    </div>
                    <div className="min-w-0 flex-1">
                      {project.type ? <p className="type-micro">{project.type}</p> : null}
                      {/* Two lines on phones, as other row lists: one cut "Whitefield campus expansi…" mid-word. */}
                      <h3 className={cn(DIRECTORY_TITLE_WRAP, project.type && "mt-0.5")}>{project.name}</h3>
                      <DirectoryMeta items={[project.city, project.valueLabel]} />
                      {/* A demonstration project is labelled here as everywhere else; a live member's summary does not count it. */}
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden">
                        <DemoBadge id={project.id} />
                        {project.verified ? <Badge variant="verify">Verified project</Badge> : null}
                      </div>
                    </div>
                    <DirectoryTrailing />
                  </Link>
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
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
          confirmations={roleConfirmations}
          fallback={
            experiences.length > 0 ? (
              <IdentitiSection boxed eyebrow="Career" title="Work history" description="Employer-confirmed roles are labelled; everything else is self declared.">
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
                      <ConfirmationLines confirmations={roleConfirmations?.[item.id]} />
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
              <IdentitiSection boxed eyebrow="Expertise" title="Skills" description="Each skill shows how it was evidenced.">
                <ul className="flex flex-wrap gap-2">
                  {skills.map((skill) => (
                    <li key={skill.id} className="rounded-md border border-border bg-white px-3 py-2">
                      <p className="text-sm font-medium text-foreground">{skill.skillName}</p>
                      <p className="text-[11px] text-muted-foreground">{SKILL_LEVEL_LABEL[skill.verificationLevel]}</p>
                    </li>
                  ))}
                </ul>
              </IdentitiSection>
            ) : isOwner ? (
              <IdentitiSection boxed eyebrow="Expertise" title="Skills">
                <EmptyState
                  title="No skills listed yet"
                  body="Skills show with verification level, from self-declared to employer-verified. Only you see this."
                  action={
                    <Link href={passportEditHref("skill")} className="text-sm font-medium text-brand hover:underline">
                      Add skills
                    </Link>
                  }
                />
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
        <IdentitiSection boxed eyebrow="What they offer" title="Professional services">
          <SectionLoadNotice what="services" />
        </IdentitiSection>
      ) : services.length > 0 ? (
        <IdentitiSection boxed eyebrow="What they offer" title="Professional services">
          <DirectoryList>
            {services.map((service) => (
              <DirectoryListItem key={service.id}>
                <div className="flex min-h-[4.25rem] min-w-0 flex-col justify-center gap-0.5 px-3.5 py-3 sm:px-4 sm:py-3.5">
                  <p className="type-card break-words">{service.name}</p>
                  {service.description ? <p className="line-clamp-2 text-sm text-text-secondary">{service.description}</p> : null}
                  <DirectoryMeta items={[service.availabilityLabel, service.locations.length > 0 ? service.locations.join(", ") : null]} />
                </div>
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </IdentitiSection>
      ) : null}
    </ProfileSectionAnchor>
  );

  const credentialsSection = (
    <ProfileSectionAnchor name="certifications" id="credentials">
      {failed.certifications ? (
        <IdentitiSection boxed eyebrow="Evidence" title="Credentials">
          <SectionLoadNotice what="credentials" />
        </IdentitiSection>
      ) : certifications.length > 0 ? (
        <IdentitiSection boxed eyebrow="Evidence" title="Credentials" description="Public credential states only. Documents stay private.">
          <DirectoryList>
            {certifications.map((item) => (
              <DirectoryListItem key={item.id}>
                <div className="flex min-h-[4.25rem] min-w-0 items-center justify-between gap-3 px-3.5 py-3 sm:px-4 sm:py-3.5">
                  <div className="min-w-0">
                    <p className="type-card break-words">{item.name}</p>
                    <DirectoryMeta items={[item.issuer, validityLabel(item.expiryDate)]} />
                  </div>
                  <CredentialStateBadge credential={item} />
                </div>
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </IdentitiSection>
      ) : null}
    </ProfileSectionAnchor>
  );

  const educationSection = (
    <ProfileSectionAnchor name="education" id="education">
      {failed.education ? (
        <IdentitiSection boxed eyebrow="Learning" title="Education and training">
          <SectionLoadNotice what="education and training" />
        </IdentitiSection>
      ) : education.length > 0 ? (
        <IdentitiSection boxed eyebrow="Learning" title="Education and training">
          <DirectoryList>
            {education.map((item) => (
              <DirectoryListItem key={item.id}>
                <div className="flex min-h-[4.25rem] min-w-0 flex-col justify-center gap-0.5 px-3.5 py-3 sm:px-4 sm:py-3.5">
                  <p className="type-card break-words">{item.institution}</p>
                  <DirectoryMeta items={[item.qualification, item.course, item.fieldOfStudy]} />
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
            {signedIn && !isOwner ? <RecommendForm toProfileId={profile.id} noun="endorsement" /> : null}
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
      {/* The same progress reading as /passport and /insights, so the owner sees one model. */}
      {isOwner && !incomplete && (await isFeatureEnabled("profile-completeness-meter")) ? (
        <PassportProgressCard
          strength={calculatePassportStrength({
            identityVerified: profile.identityVerified,
            employmentVerified: profile.employmentVerified,
            skillCount: skills.length,
            publicCredentialCount: certifications.length,
            projectCount: projects.length,
            recommendationCount: recommendations.length,
            hasName: isNamedProfile(profile.fullName),
            hasPhoto: Boolean(profile.avatarPath),
            hasHeadline: Boolean(profile.headline),
            hasLocation: Boolean(profile.city),
            experienceCount: experiences.length,
            educationCount: education.length,
            employerConfirmedCount: experiences.filter((e) => e.source === "organisation_verified").length,
          })}
        />
      ) : null}
      {isOwner ? <ProfileAudiencePreview profile={profile} isOwner={isOwner} /> : null}
    </>
  );

  const quietNote = quiet ? (
    <EmptyState
      title={`${firstName} has not added public career details yet`}
      body="Projects, roles, skills and credentials appear here once they are added. Verified items are always labelled."
    />
  ) : null;

  const hireBar = showHireBar ? (
    <ProHireBar
      profileId={profile.id}
      name={profile.fullName}
      avatarPath={profile.avatarPath}
      status={availability ?? role ?? profile.city}
      open={availability != null && isOpenToWork(profile.availabilityStatus)}
      messageHref={personMessageHref(profile.id, signedIn, publicHref)}
      signedIn={signedIn}
    />
  ) : null;

  const careerPassportCard = (
    <section className="rounded-lg border border-border bg-white p-4 sm:p-4" aria-labelledby="professional-passport-card">
      <h2 id="professional-passport-card" className="type-card">Career passport</h2>
      <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
        A limited, shareable view with a QR code. Identity documents, rates and private files are never shown.
      </p>
      <Link
        href={`/passport/${profile.handle}`}
        className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline sm:min-h-0"
      >
        Open career passport
        <ArrowUpRight className="size-4" aria-hidden />
      </Link>
    </section>
  );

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
    // Only confirmations shown on this page count: one per role in the work history.
    const confirmationCount = roleConfirmations
      ? experiences.reduce((sum, item) => sum + (roleConfirmations[item.id]?.length ?? 0), 0)
      : undefined;
    const summary = buildPassportSummary({
      profileId: profile.id,
      firstName: first,
      checks: { identity: profile.identityVerified, employment: profile.employmentVerified, trade: profile.tradeVerified },
      operatorName: OPERATOR_NAME,
      roles: failed.experiences ? null : experiences,
      skills: failed.skills ? null : skills,
      credentials: failed.certifications ? null : certifications,
      projects: failed.projects ? null : projects,
      endorsements: failed.recommendations ? null : recommendations.length,
      confirmations: confirmationCount,
      // Links only to sections that render for every viewer when they have rows.
      anchors: {
        roles: experiences.length > 0 ? "#experience" : undefined,
        skills: skills.length > 0 ? "#skills" : undefined,
        credentials: certifications.length > 0 ? "#credentials" : undefined,
        projects: projects.length > 0 ? "#projects" : undefined,
        endorsements: recommendations.length > 0 ? "#recommendations" : undefined,
      },
    });
    const requestCheck = isOwner ? (
      <Link href={passportEditHref("verification")} className="hit-area text-sm font-medium text-brand underline-offset-4 hover:underline">
        Request a check
      </Link>
    ) : null;
    const navLinks = sectionLinks([
      { id: "about", label: "About", show: Boolean(aboutSection) },
      { id: "projects", label: "Projects", show: Boolean(failed.projects) || projects.length > 0 || showEmpty },
      { id: "experience", label: "Work history", show: Boolean(failed.experiences) || experiences.length > 0 },
      { id: "skills", label: "Skills", show: Boolean(failed.skills) || skills.length > 0 },
      { id: "credentials", label: "Credentials", show: Boolean(failed.certifications) || certifications.length > 0 },
      { id: "services", label: "Services", show: Boolean(failed.services) || services.length > 0 },
      { id: "education", label: "Education", show: Boolean(failed.education) || education.length > 0 },
      {
        id: "recommendations",
        label: "Endorsements",
        show: Boolean(failed.recommendations) || recommendations.length > 0 || (signedIn && !isOwner),
      },
      { id: "posts", label: "Posts", show: Boolean(failed.posts) || posts.length > 0 || showEmpty },
    ]);
    // The header carries role, city, experience, organisation, handle and languages; the
    // card keeps what it does not, plus rows a page adds.
    const glance: GlanceRow[] = [
      {
        label: "Stated experience",
        value:
          experience?.basis === "roles" && profile.yearsExperience
            ? `${profile.yearsExperience} ${profile.yearsExperience === 1 ? "yr" : "yrs"} (self declared)`
            : null,
      },
      { label: "Works with", value: employerUnknown ? worksWith : null },
      { label: "Availability", value: availability && !headlineAvailability ? availability : null },
      { label: "Industries", value: profile.industriesServed.length > 0 ? profile.industriesServed.join(", ") : null },
      ...glanceRows,
    ];
    const hasGlanceRows = glance.some((row) => Boolean(row.value));

    return (
      // No bottom padding on phones: the shell's ad slot (mt-8) or <main>'s own padding ends the page, as on
      // job and gig pages. The hire bar keeps its own room at the end of the page (useContactBarRoom).
      <div className="content-wrap sm:pb-10">
        <ProfilePrintSheet
          profile={profile}
          experiences={experiences}
          skills={skills}
          certifications={certifications}
          education={education}
          projects={projects}
          organisationName={employerUnknown ? null : (employer?.name ?? null)}
          organisationConfirmed={employerState === "confirmed"}
          incompleteSections={printMissing}
        />
        <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-4 sm:space-y-5">
            <PersonPassportHeader
              cover={profile.coverPath ? { src: profile.coverPath, kind: "personal" } : null}
              avatar={avatar}
              eyebrow="Professional passport"
              demoId={profile.id}
              name={profile.fullName}
              headline={profile.headline}
              status={headlineAvailability ? <AvailabilityBadge status={profile.availabilityStatus} size="md" /> : null}
              facts={
                <MetaLine
                  items={[
                    { key: "role", icon: <Briefcase />, content: role },
                    { key: "experience", icon: <Clock />, content: experience?.text },
                    { key: "employer", icon: <Building2 />, content: employerContent },
                  ]}
                />
              }
              idLine={
                <MetaLine
                  items={[
                    { key: "handle", content: personHandleLabel(profile.id, profile.handle) },
                    { key: "city", icon: <MapPin />, content: profile.city },
                    { key: "languages", icon: <Languages />, content: profile.languages.length > 0 ? profile.languages.join(", ") : null },
                  ]}
                />
              }
              note={employmentCheckNote}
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
                  organisationName={employer?.name ?? null}
                  passportLabel="Open career passport"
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
              {aboutSection}
              {projectsSection}
              {experienceSection}
              {skillsSection}
              {credentialsSection}
              {servicesSection}
              {educationSection}
              {recommendationsSection}
              {postsSection}
              {quietNote}
            </div>
          </div>

          {/* The rail flows with the page: as a fixed-height scroll box it cut its last card off at the fold. */}
          <aside className="min-w-0 space-y-4 sm:space-y-5">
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
              <section className="rounded-lg border border-border bg-white p-4 sm:p-4" aria-labelledby="professional-glance">
                <h2 id="professional-glance" className="type-micro">At a glance</h2>
                <div className="mt-3">
                  <FactList rows={glance} />
                </div>
              </section>
            ) : null}
            {careerPassportCard}
          </aside>
        </div>
        {hireBar}
      </div>
    );
  }

  // No bottom padding on phones, as in the summary layout above.
  const page = (
    <div className="content-wrap space-y-4 sm:space-y-5 sm:pb-10">
      <ProfilePrintSheet
        profile={profile}
        experiences={experiences}
        skills={skills}
        certifications={certifications}
        education={education}
        projects={projects}
        organisationName={employerUnknown ? null : (employer?.name ?? null)}
        organisationConfirmed={employerState === "confirmed"}
        incompleteSections={printMissing}
      />
      <IdentityHeader
        cover={profile.coverPath}
        demoId={profile.id}
        eyebrow="Professional passport"
        title={profile.fullName}
        avatar={avatar}
        headline={profile.headline}
        meta={
          <MetaLine
            items={[
              { key: "role", icon: <Briefcase />, content: role },
              { key: "city", icon: <MapPin />, content: profile.city },
              { key: "employer", icon: <Building2 />, content: employerContent },
              { key: "years", icon: <Clock />, content: profile.yearsExperience ? `${profile.yearsExperience} yrs experience` : null },
            ]}
          />
        }
        evidence={
          // Visitors see trust labels that exist; only the owner is told none are on file yet.
          // A demonstration record says why it has none.
          !isOwner && !hasTrustLabel && !headlineAvailability && !isDemoRecordId(profile.id) ? null : (
            <>
              <EvidenceChips
                emptyLabel={noChecksLabel(profile.id, "Verification not completed yet")}
                items={[
                  { key: "identity", label: "Identity verified", show: profile.identityVerified },
                  { key: "employment", label: "Employment verified", show: profile.employmentVerified },
                ]}
                extra={headlineAvailability ? <Badge variant="primary" className="px-2 py-1 text-xs">{headlineAvailability}</Badge> : null}
              />
              {employmentCheckNote}
            </>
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
              <Link href={`/passport/${profile.handle}`}>Career passport</Link>
            </Button>
            <ProfileShareButton
              handle={profile.handle}
              occupationMode={profile.occupationMode}
              name={profile.fullName}
              contact={profile}
              organisationName={employer?.name ?? null}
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
              label="Passport evidence"
              items={[
                {
                  label: "Projects",
                  value: projects.length ? String(projects.length) : null,
                  hint: verifiedProjects.length ? `${verifiedProjects.length} verified` : null,
                },
                { label: "Roles", value: experiences.length ? String(experiences.length) : null },
                { label: "Skills", value: skills.length ? String(skills.length) : null },
                { label: "Credentials", value: certifications.length ? String(certifications.length) : null },
                { label: "Endorsements", value: recommendations.length ? String(recommendations.length) : null },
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
          {aboutSection}
          {projectsSection}
          {experienceSection}
          {skillsSection}
          {servicesSection}
          {credentialsSection}
          {educationSection}
          {recommendationsSection}
          {postsSection}
          {quietNote}
        </div>

        <aside className="min-w-0 space-y-4 sm:space-y-5 lg:sticky lg:top-20">
          {hasGlance || isOwner ? (
            <section className="rounded-lg border border-border bg-white p-4 sm:p-4" aria-labelledby="professional-glance">
              <h2 id="professional-glance" className="type-micro">At a glance</h2>
              <div className="mt-3">
                <FactList
                  rows={[
                    { label: "Focus", value: role },
                    { label: "Based in", value: profile.city },
                    { label: "Experience", value: profile.yearsExperience ? `${profile.yearsExperience} years` : null },
                    { label: "Works with", value: worksWith },
                    { label: "Availability", value: availability },
                    { label: "Languages", value: profile.languages.length > 0 ? profile.languages.join(", ") : null },
                    { label: "Industries", value: profile.industriesServed.length > 0 ? profile.industriesServed.join(", ") : null },
                    ...glanceRows,
                  ]}
                />
                {!hasGlance ? <p className="text-sm text-muted-foreground">No public details shared yet. Only you see this.</p> : null}
              </div>
            </section>
          ) : null}
          {careerPassportCard}
        </aside>
      </div>
    </div>
  );

  return (
    <>
      {page}
      {/* After the page, not its last child: there the fixed bar gave the grid a space-y margin before the ad. */}
      {hireBar}
    </>
  );
}
