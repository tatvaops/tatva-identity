import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Briefcase, Building2, Clock, Languages, Lock, MapPin, ShieldCheck } from "lucide-react";
import { AvailabilityBadge, VerificationBadge } from "@/components/identity/verification";
import { InitialsAvatar } from "@/components/identity/visuals";
import { EndorsementQuote } from "@/features/identiti/endorsement-quote";
import { PassportQr } from "@/components/identity/passport-qr";
import { CredentialCard } from "@/components/identity/credential-card";
import { PassportStrength, ProjectCard } from "@/components/cards/entity-cards";
import { projectTypeLabel } from "@/features/projects/project-card";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { calculatePassportStrength } from "@/lib/domain/passport-strength";
import { CREDENTIAL_CATEGORIES } from "@/lib/domain/credentials";
import { noChecksLabel } from "@/lib/domain/demo";
import { passportEditHref, passportItemHref } from "@/lib/domain/passport-links";
import { headerFlags, flagsFromEvidence, SKILL_LEVEL_LABEL } from "@/lib/domain/verification";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { isGigOccupation, personPublicHref } from "@/lib/domain/identiti-routes";
import { personHandleLabel } from "@/lib/domain/public-handle";
import { isFeatureEnabled } from "@/lib/features/flags";
import { OPERATOR_NAME } from "@/lib/trust/content";
import { PassportSummaryPanel } from "@/features/profile/passport-summary";
import { PersonPassportHeader } from "@/features/profile/person-passport-header";
import {
  PROFILE_PASSPORT_SUMMARY_KEY,
  buildPassportSummary,
  experienceFact,
  firstNameOf,
} from "@/features/profile/passport-summary-model";
import { IdentitiSection, IdentityHeader, MetaLine, ReadableText } from "@/features/identiti/identiti-chrome";
import { PassportSharePanel } from "@/features/passport/passport-share-panel";
import { PassportSectionNav } from "@/features/passport/passport-section-nav";
import { ConfirmationLines } from "@/features/confirmations/confirmation-lines";
import type { PublicConfirmationMap } from "@/lib/domain/work-confirmation";
import {
  checklistFor,
  employerCheckIsSeparate,
  employerLineState,
  employmentChecked,
  employmentSummary,
  evidenceCardState,
  planPassportSections,
  renderedSections,
  showCompletenessPercent,
  type PassportSectionId,
} from "@/features/passport/public-passport-model";
import type {
  Experience,
  NetworkProject,
  ProfileCertification,
  ProfileEducation,
  ProfileSkill,
  PublicProfile,
  RecommendationRow,
} from "@/lib/types/identity";

/** A current organisation that may be named to this viewer. */
export type PassportEmployer = { id: string; name: string; href: string };

/** Which list reads failed. A failed read is shown as unavailable, never as empty. */
export type PassportReadFailures = Partial<
  Record<"experiences" | "skills" | "credentials" | "projects" | "references" | "education" | "photos" | "reviews", boolean>
>;

function SectionUnavailable({ what }: Readonly<{ what: string }>) {
  return (
    <p role="status" className="rounded-md border border-dashed border-border-strong bg-surface-muted px-3 py-2.5 text-sm leading-6 text-text-secondary">
      Couldn&rsquo;t load {what} right now. Nothing is shown rather than an incomplete list. Try again in a moment.
    </p>
  );
}

export async function PublicPassportView({
  profile,
  experiences,
  skills,
  certifications,
  projects,
  recommendations,
  education = [],
  origin,
  showAvailability = true,
  isOwner = false,
  employer = null,
  failed = {},
  withheld = {},
  gateCheckHref = null,
  roleConfirmations,
  photos,
  reviewCount,
  photoConfirmations,
}: {
  profile: PublicProfile;
  experiences: Experience[];
  skills: ProfileSkill[];
  certifications: ProfileCertification[];
  projects: NetworkProject[];
  recommendations: RecommendationRow[];
  education?: ProfileEducation[];
  origin: string;
  showAvailability?: boolean;
  /** The signed-in viewer owns this passport. Adds a private note; visitors never see it. */
  isOwner?: boolean;
  /** Current organisation, only when this viewer may see employment. */
  employer?: PassportEmployer | null;
  failed?: PassportReadFailures;
  /**
   * Sections the owner's privacy settings hide from this viewer. Their lists arrive empty,
   * so the "N% of sections present" figure is left out: it would report them as absent.
   */
  withheld?: Partial<Record<"experiences" | "projects", boolean>>;
  /** Low-bandwidth gate check page for this passport, when that feature is on. */
  gateCheckHref?: string | null;
  /**
   * "Confirmed by <name>" lines per role id (work confirmations by link). Absent while that
   * feature is off or not migrated; a role's existing label never changes.
   */
  roleConfirmations?: PublicConfirmationMap;
  /**
   * A gig worker's work photos, supervisor review count and confirmations per photo. This
   * page lists none of them: the passport summary counts them, as the gig worker page does.
   * Absent for other members, whose profile page counts none of them either.
   */
  photos?: readonly Readonly<{ id: string; supervisor_verified: boolean; brand_verified: boolean }>[];
  reviewCount?: number;
  photoConfirmations?: PublicConfirmationMap;
}) {
  const url = `${origin}/passport/${profile.handle}`;
  const employment = employmentSummary({
    employmentVerified: profile.employmentVerified,
    experiences,
    failed: Boolean(failed.experiences),
  });
  const passport = calculatePassportStrength({
    identityVerified: profile.identityVerified,
    // Same rule as the Employment section below, so the checklist and the section cannot disagree.
    employmentVerified: employmentChecked(profile.employmentVerified, employment),
    skillCount: skills.length,
    publicCredentialCount: certifications.length,
    projectCount: projects.length,
    recommendationCount: recommendations.length,
    hasName: Boolean(profile.fullName.trim() && profile.fullName !== "New professional"),
    hasPhoto: Boolean(profile.avatarPath),
    hasHeadline: Boolean(profile.headline),
    hasLocation: Boolean(profile.city),
    experienceCount: experiences.length,
    educationCount: education.length,
    employerConfirmedCount: experiences.filter((e) => e.source === "organisation_verified").length,
  });
  // "Confirmed" only when that organisation confirmed the current role, as on the profile page.
  const employerState = employerLineState({
    experiences,
    organisationId: employer?.id,
    rolesFailed: employment.kind === "unavailable",
  });
  const flags = headerFlags(flagsFromEvidence({ profile, skills, certifications, projects }));
  const fullProfileHref = personPublicHref(profile.handle, profile.occupationMode);

  const plan = planPassportSections({
    identityVerified: profile.identityVerified,
    hasAbout: Boolean(profile.about),
    headerStatesUnverified: flags.length === 0,
    employment,
    hasEmployer: Boolean(employer),
    skillCount: skills.length,
    projectCount: projects.length,
    credentialCount: certifications.length,
    educationCount: education.length,
    referenceCount: recommendations.length,
    availabilityVisible: showAvailability,
    availabilityInformative: profile.availabilityStatus !== "not_looking" || profile.preferredRoles.length > 0,
    failed,
  });
  const stateOf = (id: PassportSectionId) => plan.find((section) => section.id === id)?.state ?? "empty";
  const visible = renderedSections(plan);
  const onPage = new Set<string>(visible.map((section) => section.id));
  const notOnPage = plan.filter((section) => section.state === "empty" && section.id !== "availability");

  const unavailable = new Set<string>();
  if (failed.experiences) unavailable.add("employment");
  if (failed.skills) unavailable.add("skills");
  if (failed.projects) unavailable.add("projects");
  if (failed.credentials) unavailable.add("credentials");
  if (failed.education) unavailable.add("education");
  if (failed.references) unavailable.add("references");
  // The percentage counts every section, so it is only shown when every read succeeded
  // and no section is withheld from this viewer.
  const anyFailed = unavailable.size > 0;
  const showPercent = showCompletenessPercent({ anyFailed, withheld });
  const checklist = checklistFor(passport.components, { isOwner, unavailable });
  const firstName = profile.fullName.trim().split(/\s+/)[0] || "This person";
  const evidenceCard = evidenceCardState({
    anyFailed,
    checklistCount: checklist.length,
    renderedSectionCount: visible.length,
  });

  // The passport summary layout (switch profile-passport-summary). Off: the earlier header
  // badges and the evidence checklist card.
  const summaryLayout = await isFeatureEnabled(PROFILE_PASSPORT_SUMMARY_KEY);

  const shareBlock = (
    <>
      <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-muted-foreground">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>Limited public view. Identity documents, rates and private files are never shown here.</span>
      </p>
      <PassportSharePanel
        path={`/passport/${profile.handle}`}
        url={url}
        name={profile.fullName}
        className="mt-4 border-t border-border pt-4"
      />
      <div className="mt-4 hidden print:block">
        <PassportQr url={url} />
      </div>
    </>
  );

  const qrCard = (
    <section
      className="flex flex-col items-center rounded-lg border border-border bg-white p-3.5 text-center sm:p-4 print:hidden"
      aria-labelledby="passport-qr-heading"
    >
      <h2 id="passport-qr-heading" className="type-micro">
        Share this passport
      </h2>
      <div className="mt-2.5 rounded-md border border-border bg-white p-2 sm:mt-3">
        <PassportQr url={url} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Scan to open this passport</p>
      <Button className="mt-2.5 h-11 w-full sm:mt-3 sm:h-9" variant="outline" asChild>
        <Link href={fullProfileHref}>Full profile</Link>
      </Button>
    </section>
  );

  const avatar = (
    <InitialsAvatar
      initials={initialsFromName(profile.fullName)}
      hue={hueFromId(profile.id)}
      size={88}
      className="ring-4 ring-white shadow-sm"
      src={profile.avatarPath}
    />
  );

  let header: ReactNode;
  let evidence: ReactNode;
  if (summaryLayout) {
    const gig = isGigOccupation(profile.occupationMode);
    // The roles this passport lists: only organisation-verified ones when any exist
    // (employmentSummary). The header's experience is worked out from these.
    const listedRoles: Experience[] | null =
      employment.kind === "roles" ? employment.roles : employment.kind === "unavailable" ? null : [];
    const experience = experienceFact({ roles: listedRoles, statedYears: profile.yearsExperience });
    // The summary counts every role this viewer may see, as the profile page does, so the two
    // summaries agree. Roles link to Employment only when it lists all of them (onlyVerified is
    // also set when every role is organisation-verified, so the counts decide).
    const allRolesListed = employment.kind !== "roles" || employment.roles.length === experiences.length;
    const summary = buildPassportSummary({
      profileId: profile.id,
      firstName: firstNameOf(profile.fullName),
      checks: { identity: profile.identityVerified, employment: profile.employmentVerified, trade: profile.tradeVerified },
      operatorName: OPERATOR_NAME,
      roles: failed.experiences ? null : experiences,
      skills: failed.skills ? null : skills,
      credentials: failed.credentials ? null : certifications,
      projects: failed.projects ? null : projects,
      photos: failed.photos ? null : photos,
      reviews: failed.reviews ? null : reviewCount,
      endorsements: failed.references ? null : recommendations.length,
      endorsementNoun: "reference",
      // Confirmations under those roles and under work photos, as on the profile page.
      confirmations:
        roleConfirmations || photoConfirmations
          ? experiences.reduce((sum, item) => sum + (roleConfirmations?.[item.id]?.length ?? 0), 0) +
            (photos ?? []).reduce((sum, item) => sum + (photoConfirmations?.[item.id]?.length ?? 0), 0)
          : undefined,
      anchors: {
        roles: onPage.has("employment") && allRolesListed ? "#employment" : undefined,
        skills: onPage.has("skills") ? "#skills" : undefined,
        credentials: onPage.has("credentials") ? "#credentials" : undefined,
        projects: onPage.has("projects") ? "#projects" : undefined,
        endorsements: onPage.has("references") ? "#references" : undefined,
      },
    });
    header = (
      <PersonPassportHeader
        cover={profile.coverPath ? { src: profile.coverPath, kind: "personal" } : null}
        avatar={avatar}
        eyebrow={gig ? "Skill passport" : "Career passport"}
        demoId={profile.id}
        name={profile.fullName}
        headline={profile.headline}
        status={showAvailability ? <AvailabilityBadge status={profile.availabilityStatus} size="md" /> : null}
        facts={
          <MetaLine
            items={[
              { key: "specialisation", icon: <Briefcase />, content: profile.specialisation },
              { key: "experience", icon: <Clock />, content: experience?.text },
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
      >
        {shareBlock}
      </PersonPassportHeader>
    );
    evidence = (
      <PassportSummaryPanel
        summary={summary}
        variant="card"
        headingId="passport-summary"
        verifiedAction={
          isOwner ? (
            <Link href={passportEditHref("verification")} className="hit-area text-sm font-medium text-brand underline-offset-4 hover:underline">
              Request a check
            </Link>
          ) : null
        }
        footer={
          // Only an empty page may be described as empty (About or education may still show).
          summary.nothing && visible.length === 0 && !isOwner ? (
            <p className="mt-3 border-t border-border pt-2.5 text-sm leading-6 text-text-secondary">
              {firstName} has not added public details to this passport yet. Skills, projects, credentials and completed checks
              appear here as they are added and confirmed.
            </p>
          ) : null
        }
        className="shadow-[var(--shadow-card)] sm:p-5"
      />
    );
  } else {
    header = (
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
              { key: "city", icon: <MapPin />, content: profile.city },
              { key: "specialisation", icon: <Briefcase />, content: profile.specialisation },
              { key: "languages", icon: <Languages />, content: profile.languages.length > 0 ? profile.languages.join(", ") : null },
            ]}
          />
        }
        evidence={
          <div className="flex flex-wrap items-center gap-2">
            {showAvailability ? <AvailabilityBadge status={profile.availabilityStatus} /> : null}
            {flags.length === 0 ? (
              <p className="text-xs text-muted-foreground">{noChecksLabel(profile.id, "Verification has not been completed yet.")}</p>
            ) : (
              flags.map((flag) => <VerificationBadge key={flag.kind} flag={flag} />)
            )}
          </div>
        }
      >
        {shareBlock}
      </IdentityHeader>
    );
    evidence =
      evidenceCard === "unavailable" ? (
        <section role="status" className="rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-card)] sm:p-5">
          <p className="type-micro text-brand">Passport evidence</p>
          <h2 className="mt-1 type-section sm:text-xl">Some details couldn&rsquo;t be loaded</h2>
          <p className="mt-1.5 text-sm leading-6 text-text-secondary sm:mt-2">
            Part of this passport could not be read just now, so no summary is shown. The sections below say which parts are
            missing. Try again in a moment.
          </p>
        </section>
      ) : evidenceCard === "no_checks" ? (
        <section className="rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-card)] sm:p-5">
          <p className="type-micro text-brand">Passport evidence</p>
          <h2 className="mt-1 type-section sm:text-xl">No checks completed yet</h2>
          <p className="mt-1.5 text-sm leading-6 text-text-secondary sm:mt-2">
            No verification checks are complete on this passport yet. What {firstName} has shared is below.
          </p>
        </section>
      ) : evidenceCard === "nothing_public" ? (
        <section className="rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-card)] sm:p-5">
          <p className="type-micro text-brand">Passport evidence</p>
          <h2 className="mt-1 type-section sm:text-xl">Passport in progress</h2>
          <p className="mt-1.5 text-sm leading-6 text-text-secondary sm:mt-2">
            {firstName} has not added public details to this passport yet. Skills, projects, credentials and completed checks
            appear here as they are added and confirmed.
          </p>
        </section>
      ) : (
        <div className="min-w-0 space-y-2.5">
          <PassportStrength
            completeness={passport.completeness}
            components={checklist}
            // A share of an incomplete or partly withheld read is not a fact; the completed checks still are.
            hidePercent={!showPercent}
            hrefFor={(id) => {
              if (onPage.has(id)) return `#${id}`;
              // Headline and location live in the header; the owner goes to the workspace to fill a gap.
              return isOwner ? passportItemHref({ id, complete: checklist.some((item) => item.id === id && item.complete) }) : "#passport-top";
            }}
          />
          {anyFailed ? (
            <p
              role="status"
              className="rounded-md border border-dashed border-border-strong bg-surface-muted px-3 py-2.5 text-sm leading-6 text-text-secondary"
            >
              Some details couldn&rsquo;t be loaded, so this list is incomplete. The sections below say which parts are
              missing. Try again in a moment.
            </p>
          ) : null}
        </div>
      );
  }

  return (
    // No bottom padding on phones: the shell's ad slot (mt-8) or <main>'s own padding ends the page, as on job pages.
    <div id="passport-top" className="w-full scroll-mt-24 space-y-4 sm:space-y-5 sm:pb-10 print:max-w-none print:space-y-4">
      {header}

      {isOwner && notOnPage.length > 0 ? (
        <aside
          aria-label="Only you see this"
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-dashed border-border-strong bg-surface-muted px-3.5 py-3 print:hidden sm:px-4"
        >
          <p className="min-w-0 text-sm leading-6 text-text-secondary">
            <span className="font-medium text-foreground">Only you see this.</span> Visitors are not shown sections with nothing in
            them yet: {notOnPage.map((section) => section.label).join(", ")}.
          </p>
          <Link
            href="/passport"
            className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-9"
          >
            Complete your passport
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        </aside>
      ) : null}

      {/* items-start: the evidence card keeps its own height instead of stretching to the QR card. */}
      <div className="grid gap-4 sm:gap-5 md:grid-cols-[minmax(0,1fr)_220px] md:items-start">
        {evidence}
        {qrCard}
      </div>

      {/* Mounted with one section too: it lands a section a link names (#credentials), and shows its bar from two. */}
      {visible.length > 0 ? <PassportSectionNav sections={visible.map(({ id, label }) => ({ id, label }))} /> : null}

      {stateOf("about") === "shown" && profile.about ? (
        <IdentitiSection boxed id="about" eyebrow="In their words" title="About">
          <ReadableText>{profile.about}</ReadableText>
        </IdentitiSection>
      ) : null}

      {stateOf("identity") === "shown" ? (
        <IdentitiSection boxed id="identity" eyebrow="Checks" title="Identity">
          <p className="text-sm text-foreground">
            {profile.identityVerified
              ? "Identity is verified. Document numbers stay private."
              : "Identity is not verified yet."}
          </p>
        </IdentitiSection>
      ) : null}

      {stateOf("employment") !== "empty" ? (
        <IdentitiSection
          boxed
          id="employment"
          eyebrow="Career"
          title="Employment"
          description={
            employment.kind === "roles"
              ? employment.onlyVerified
                ? "Showing organisation-verified roles."
                : employment.profileVerified
                  ? "An employment check is complete for this profile. It does not name an organisation. Each role below carries its own label."
                  : "Roles below are self declared and have not been confirmed by an organisation."
              : undefined
          }
        >
          {employment.kind === "unavailable" ? (
            <>
              {employment.profileVerified ? (
                <p className="mb-2.5 text-sm text-foreground">
                    An employment check is complete for this profile. It does not name an organisation.
                  </p>
              ) : null}
              <SectionUnavailable what="roles" />
            </>
          ) : null}

          {employment.kind === "verified_only" ? (
            <div className="flex items-start gap-3">
              <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-md bg-[color-mix(in_srgb,var(--verify)_10%,white)] text-verify" aria-hidden>
                <ShieldCheck className="size-4.5" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">An employment check is complete for this profile.</p>
                <p className="mt-0.5 text-sm leading-6 text-muted-foreground">
                  The check does not name an organisation, and individual roles are not listed on this passport. Payroll and
                  contract details stay private.
                </p>
              </div>
            </div>
          ) : null}

          {employment.kind === "roles" ? (
            <ul className="divide-y divide-border">
              {employment.roles.map((exp) => (
                <li key={exp.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="type-card break-words">{exp.title}</p>
                    <p className="text-sm text-muted-foreground">{exp.organisationNameText}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {exp.isCurrent ? <Badge variant="primary">Current</Badge> : null}
                    {exp.source === "organisation_verified" ? (
                      <Badge variant="verify">Organisation verified</Badge>
                    ) : (
                      <Badge variant="muted">Self declared</Badge>
                    )}
                  </div>
                  <ConfirmationLines confirmations={roleConfirmations?.[exp.id]} className="mt-0 basis-full" />
                </li>
              ))}
            </ul>
          ) : null}

          {employer ? (
            <div className={employment.kind === "empty" ? "text-sm" : "mt-3 border-t border-border pt-3 text-sm"}>
              <p className="flex flex-wrap items-center gap-x-2">
                <Building2 className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="text-muted-foreground">Current organisation listed on the profile:</span>
                <Link
                  href={employer.href}
                  className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-4 hover:underline sm:min-h-0"
                >
                  {employer.name}
                </Link>
              </p>
              <p className="text-xs leading-5 text-muted-foreground sm:mt-1">
                {employerCheckIsSeparate(employment)
                  ? "Listed by the profile, not confirmed by the employment check above."
                  : employerState === "confirmed"
                    ? "This organisation confirmed the current role."
                    : employerState === "unknown"
                      ? "Listed by the profile. Whether the organisation confirmed it could not be loaded."
                      : "Listed by the profile, not confirmed by the organisation."}
              </p>
            </div>
          ) : null}
        </IdentitiSection>
      ) : null}

      {stateOf("skills") !== "empty" ? (
        <IdentitiSection boxed id="skills" eyebrow="Expertise" title="Skills">
          {stateOf("skills") === "unavailable" ? (
            <SectionUnavailable what="skills" />
          ) : (
            <ul className="flex flex-wrap gap-2">
              {skills.map((skill) => (
                <li key={skill.id} className="rounded-md border border-border bg-white px-3 py-2">
                  <p className="text-sm font-medium text-foreground">{skill.skillName}</p>
                  <p className="text-[11px] text-muted-foreground">{SKILL_LEVEL_LABEL[skill.verificationLevel]}</p>
                </li>
              ))}
            </ul>
          )}
        </IdentitiSection>
      ) : null}

      {stateOf("projects") !== "empty" ? (
        <IdentitiSection boxed id="projects" eyebrow="Work" title="Projects">
          {stateOf("projects") === "unavailable" ? (
            <SectionUnavailable what="projects" />
          ) : (
            <DirectoryList>
              {projects.map((project) => (
                <DirectoryListItem key={project.id}>
                  {/* Same type wording as /projects and the project page ("Campus", not "campus"). */}
                  <ProjectCard project={project.type ? { ...project, type: projectTypeLabel(project.type) } : project} />
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
        </IdentitiSection>
      ) : null}

      {stateOf("credentials") !== "empty" ? (
        <IdentitiSection boxed id="credentials" eyebrow="Evidence" title="Credentials" description="Credential files stay private. Only the public state is shown.">
          {stateOf("credentials") === "unavailable" ? (
            <SectionUnavailable what="credentials" />
          ) : (
            <div className="space-y-5">
              {CREDENTIAL_CATEGORIES.map((category) => {
                const items = certifications.filter((c) => c.category === category.id);
                if (items.length === 0) return null;
                return (
                  <div key={category.id}>
                    <h3 className="type-micro mb-2">{category.label}</h3>
                    <DirectoryList>
                      {items.map((item) => (
                        <DirectoryListItem key={item.id}>
                          <div className="px-3.5 py-3 sm:px-4 sm:py-3.5">
                            <CredentialCard credential={item} />
                          </div>
                        </DirectoryListItem>
                      ))}
                    </DirectoryList>
                  </div>
                );
              })}
            </div>
          )}
        </IdentitiSection>
      ) : null}

      {stateOf("education") !== "empty" ? (
        <IdentitiSection boxed id="education" eyebrow="Learning" title="Education and training">
          {stateOf("education") === "unavailable" ? (
            <SectionUnavailable what="education and training" />
          ) : (
            <ul className="divide-y divide-border">
              {education.map((item) => (
                <li key={item.id} className="py-3 text-sm first:pt-0 last:pb-0">
                  <p className="type-card break-words">{item.institution}</p>
                  <p className="text-muted-foreground">{[item.qualification, item.course, item.fieldOfStudy].filter(Boolean).join(" · ")}</p>
                </li>
              ))}
            </ul>
          )}
        </IdentitiSection>
      ) : null}

      {stateOf("references") !== "empty" ? (
        <IdentitiSection boxed id="references" eyebrow="Peers" title="References">
          {stateOf("references") === "unavailable" ? (
            <SectionUnavailable what="references" />
          ) : (
            <div className="space-y-3">
              {recommendations.map((row) => (
                <EndorsementQuote key={row.id} item={row} />
              ))}
            </div>
          )}
        </IdentitiSection>
      ) : null}

      {stateOf("availability") === "shown" ? (
        <IdentitiSection boxed id="availability" eyebrow="Status" title="Availability">
          <AvailabilityBadge status={profile.availabilityStatus} />
          {profile.preferredRoles.length > 0 && (
            // Labelled, so a role chip is read as a preference and not as an availability state.
            <div className="mt-3">
              <p className="type-micro">Preferred roles</p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Preferred roles">
                {profile.preferredRoles.map((role) => (
                  <li key={role}>
                    <Badge variant="outline">{role}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </IdentitiSection>
      ) : null}

      {gateCheckHref ? (
        <p className="px-1 text-center text-xs leading-5 text-muted-foreground print:hidden">
          Checking this person in at a site gate?{" "}
          <Link
            href={gateCheckHref}
            className="inline-flex min-h-11 items-center font-medium text-text-secondary underline underline-offset-4 hover:text-brand focus-visible:text-brand focus-visible:outline-none sm:min-h-0"
          >
            Gate check view
          </Link>
        </p>
      ) : null}
    </div>
  );
}
