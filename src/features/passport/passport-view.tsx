import Link from "next/link";
import type { ReactNode } from "react";
import { Camera, Lock, PenLine, QrCode } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { KeepCurrentInView } from "@/components/ui/keep-current-in-view";
import { ProjectCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { CredentialCard } from "@/components/identity/credential-card";
import { EmptyState } from "@/components/states/empty-state";
import { ProfileSectionEdit } from "@/features/profile/profile-edit";
import { AskRecommendationForm } from "@/features/profile/recommend-request";
import { OwnerDeleteButton } from "@/components/identity/owner-delete-button";
import { OwnerEntryActions } from "@/components/identity/owner-entry-actions";
import { PhotoFrame } from "@/components/identity/media-photo";
import { CoverBand, InitialsAvatar } from "@/components/identity/visuals";
import { PassportRoleRow, PassportWorkPhotoCard, type PassportWorkPhoto } from "@/features/passport/passport-entries";
import { PassportProgressCard } from "@/features/passport/passport-progress";
import { isFeatureEnabled } from "@/lib/features/flags";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { PassportSharePanel } from "@/features/passport/passport-share-panel";
import { CredentialExpiryAlerts, CredentialExpiryChip, PASSPORT_CREDENTIAL_EXPIRY_ALERTS_KEY } from "@/features/passport/credential-expiry-alerts";
import { PASSPORT_VERIFICATION_TRACKER_KEY, VerificationTracker } from "@/features/passport/verification-tracker";
import {
  removeCertification,
  removeEducation,
  removeEvidenceItem,
  removeProfileService,
  removeSkill,
  removeSkillFact,
} from "@/lib/actions/profile";
import { AvailabilityBadge, VerificationBadge } from "@/components/identity/verification";
import { calculatePassportStrength } from "@/lib/domain/passport-strength";
import { passportEditHref } from "@/lib/domain/passport-links";
import { publicHandleLabel } from "@/lib/domain/public-handle";
import { isNamedProfile } from "@/lib/domain/unnamed-profile";
import { CREDENTIAL_CATEGORIES } from "@/lib/domain/credentials";
import { flagsFromEvidence, headerFlags, SKILL_LEVEL_LABEL } from "@/lib/domain/verification";
import { resolvePassportSection } from "@/lib/domain/passport-workspace";
import { evidenceTrustLabel } from "@/lib/domain/evidence";
import { publicMediaUrl } from "@/lib/media/public-url";
import {
  editableCredential,
  editableEducation,
  editableService,
  editableSkill,
  editableSkillFact,
} from "@/lib/data/profile-write";
import type { OwnCheckRequest } from "@/lib/data/workspace";
import type {
  EvidenceItem,
  Experience,
  NetworkProject,
  ProfileCertification,
  ProfileEducation,
  ProfileService,
  ProfileSkill,
  PublicProfile,
  RecommendationRow,
} from "@/lib/types/identity";

const SECTION_COPY: Record<string, { title: string; body: string }> = {
  identity: { title: "Identity", body: "How complete your passport is, and what to add next." },
  employment: { title: "Employment", body: "Self-declared roles stay here. Employer-confirmed roles are labelled when verified." },
  skills: { title: "Skills", body: "Verification levels are public; evidence files stay private." },
  services: { title: "Services", body: "Work clients can request from you directly." },
  projects: { title: "Projects", body: "Projects you opted into as a contributor." },
  credentials: { title: "Credentials", body: "Credential wallet. Files stay private." },
  education: { title: "Education", body: "Education and training records. Certifications can also live in Credentials." },
  references: { title: "References", body: "Written by people you have worked with." },
  availability: { title: "Availability", body: "What you are open to right now." },
  evidence: { title: "Evidence", body: "Work photos and site skills stay claimed until a supervisor or the Tatva team confirms them." },
  documents: { title: "Documents", body: "Private files for verification. Never shown on your public passport." },
};

/** Edit buttons beside a section title: outlined, and tall enough to tap on a phone. */
const SECTION_BUTTON = { variant: "outline", className: "h-11 bg-white sm:h-8" } as const;

const CHECK_LABEL: Record<string, string> = {
  identity: "Identity check",
  employment: "Employment check",
  trade: "Trade check",
  skill: "Skill check",
  credential: "Credential check",
  project: "Project check",
};

const CHECK_STATUS: Record<string, string> = {
  pending: "Waiting for review",
  approved: "Approved",
  declined: "Not approved",
};

function formatDay(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

function SectionHead({ id, action, body }: { id: string; action?: ReactNode; body?: string }) {
  const copy = SECTION_COPY[id];
  if (!copy) return null;
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="type-section">{copy.title}</h2>
        <p className="mt-1 text-sm leading-6 text-text-secondary">{body ?? copy.body}</p>
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}

function TrustLabel({ verified, children }: { verified: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm px-1.5 py-0.5 text-[11px] font-medium",
        verified ? "bg-success/10 text-verify" : "bg-surface-muted text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

const ROW =
  "relative z-10 flex min-h-[3.75rem] min-w-0 items-start gap-2.5 px-3 py-2.5 text-sm sm:min-h-[4.25rem] sm:gap-3.5 sm:px-4 sm:py-3.5";

const SECTION_NAV = [
  ["identity", "Identity"],
  ["employment", "Employment"],
  ["skills", "Skills"],
  ["services", "Services"],
  ["projects", "Projects"],
  ["credentials", "Credentials"],
  ["education", "Education"],
  ["references", "References"],
  ["availability", "Availability"],
  ["evidence", "Evidence"],
  ["documents", "Documents"],
] as const;

export async function PassportView({
  profile,
  section = "identity",
  experiences,
  skills,
  certifications,
  projects,
  recommendations,
  education = [],
  portfolio = [],
  facts = [],
  services = [],
  evidence = [],
  documentCount = null,
  checkRequests = [],
  roleFooters,
  photoFooters,
  referencesExtra,
  evidenceCopy,
}: {
  profile: PublicProfile;
  section?: string;
  experiences: Experience[];
  skills: ProfileSkill[];
  certifications: ProfileCertification[];
  projects: NetworkProject[];
  recommendations: RecommendationRow[];
  education?: ProfileEducation[];
  portfolio?: PassportWorkPhoto[];
  facts?: Array<{
    id: string;
    skill_name: string;
    proficiency: string | null;
    years_experience: number | null;
    verified_projects: number;
    /** Prefills the edit window, so saving it never drops the tools. */
    tools_owned?: string[] | null;
  }>;
  services?: ProfileService[];
  evidence?: EvidenceItem[];
  /** Files in the private vault, or null when the count could not be loaded. */
  documentCount?: number | null;
  /** Checks this person asked an operator for, newest first. */
  checkRequests?: OwnCheckRequest[];
  /** Mount point (work confirmations): drawn under a role's labels, keyed by experience id. */
  roleFooters?: Readonly<Record<string, ReactNode>>;
  /** Mount point (work confirmations): drawn under a work photo's labels, keyed by photo id. */
  photoFooters?: Readonly<Record<string, ReactNode>>;
  /** Mount point: after the references list ("Confirmations you gave"). */
  referencesExtra?: ReactNode;
  /** Evidence wording while work confirmations by link are live (header line and empty state). Left out: the usual wording. */
  evidenceCopy?: { intro: string; empty: string };
}) {
  const strength = calculatePassportStrength({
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
  });
  const current = resolvePassportSection(section);
  const flags = headerFlags(flagsFromEvidence({ profile, skills, certifications, projects }));
  const [expiryOn, trackerOn] = await Promise.all([
    isFeatureEnabled(PASSPORT_CREDENTIAL_EXPIRY_ALERTS_KEY),
    isFeatureEnabled(PASSPORT_VERIFICATION_TRACKER_KEY),
  ]);
  const now = new Date();
  const publicPath = `/passport/${profile.handle}`;
  // A generated signup handle (u-…) is an internal id: never printed, and nothing that prints it is offered.
  const handleLabel = publicHandleLabel(profile.handle);
  const pendingChecks = [...new Set(checkRequests.filter((request) => request.status === "pending").map((request) => request.kind))];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Cover + avatar header: an intentional restyle of the workspace header with no
          feature switch (real cover/avatar, or the branded CoverBand/InitialsAvatar fallback). */}
      <header className="overflow-hidden rounded-lg border border-border bg-white motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
        <div className="relative">
          <CoverBand tone="office" src={profile.coverPath} className="h-20 sm:h-24" />
          <Link
            href={passportEditHref("photo")}
            className="absolute right-2.5 top-2.5 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-white/95 px-3 text-xs font-medium text-foreground shadow-sm transition-colors hover:border-brand/40 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Camera className="size-3.5" aria-hidden />
            {profile.coverPath ? "Change cover" : "Add a cover"}
          </Link>
        </div>
        <div className="px-3.5 pb-3.5 sm:px-5 sm:pb-4">
          <div className="-mt-8 flex flex-wrap items-end justify-between gap-3 sm:-mt-9">
            <span className="relative shrink-0">
              <InitialsAvatar
                initials={initialsFromName(profile.fullName)}
                hue={hueFromId(profile.id)}
                size={84}
                src={profile.avatarPath}
                className="ring-4 ring-white shadow-sm"
              />
              <Link
                href={passportEditHref("photo")}
                aria-label={profile.avatarPath ? "Change your photograph" : "Add a photograph"}
                className="absolute -bottom-1 -right-1 grid size-9 place-items-center rounded-full border border-border bg-white text-foreground shadow-sm transition-colors hover:border-brand/40 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Camera className="size-4" aria-hidden />
              </Link>
            </span>
            <div className="flex min-w-0 flex-wrap gap-2">
              <Button asChild className="h-11 sm:h-9">
                <Link href={passportEditHref("about")}>
                  <PenLine aria-hidden />
                  Edit details
                </Link>
              </Button>
              <Button asChild variant="outline" className="h-11 bg-white sm:h-9">
                <Link href={publicPath}>
                  <QrCode aria-hidden />
                  Public passport
                </Link>
              </Button>
            </div>
          </div>
          <div className="mt-2.5 min-w-0">
            <p className="type-micro flex items-center gap-1.5">
              <Lock className="size-3" aria-hidden />
              Private workspace
            </p>
            <h1 className="type-page mt-1 text-[1.65rem] sm:text-[2.05rem]">Professional passport</h1>
            <p className="mt-1 text-sm leading-6 text-text-secondary">
              <span className="font-medium text-foreground">{profile.fullName}</span>
              {profile.headline ? <> · {profile.headline}</> : null}
            </p>
            <p className="mt-1 text-sm leading-6 text-text-secondary">
              Edit what goes on your passport.{" "}
              {handleLabel ? (
                <>
                  Your public QR passport is{" "}
                  <Link
                    className="break-all font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                    href={publicPath}
                  >
                    {handleLabel}
                  </Link>
                </>
              ) : (
                <>
                  You have not chosen your public link yet.{" "}
                  <Link
                    className="font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                    href="/settings#profile"
                  >
                    Choose your link
                  </Link>
                </>
              )}
            </p>
          </div>
          {handleLabel ? (
            <PassportSharePanel
              path={publicPath}
              name={profile.fullName}
              showPrint={false}
              className="mt-3 border-t border-border pt-3"
            />
          ) : null}
        </div>
      </header>
      <nav
        aria-label="Passport sections"
        className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-3 border-b border-border bg-background/95 px-3 py-2 backdrop-blur-md md:-mx-6 md:px-6 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none"
      >
        <ul className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-wrap">
          {SECTION_NAV.map(([id, label]) => (
            <li key={id} className="shrink-0">
              <Link
                href={`/passport?section=${id}`}
                aria-current={current === id ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9",
                  current === id
                    ? "border-foreground bg-foreground font-medium text-primary-foreground"
                    : "border-border bg-white text-text-secondary hover:border-border-strong hover:text-foreground",
                )}
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <KeepCurrentInView current={current} />
      </nav>
      {current === "identity" && (
        <section className="space-y-3 sm:space-y-4">
          <SectionHead
            id="identity"
            action={
              <>
                <ProfileSectionEdit {...SECTION_BUTTON} kind="about" label="Edit details" />
                <ProfileSectionEdit {...SECTION_BUTTON} kind="photo" label="Change photos" />
                <ProfileSectionEdit {...SECTION_BUTTON} kind="verification" label="Request a check" />
              </>
            }
          />
          {expiryOn ? <CredentialExpiryAlerts credentials={certifications} now={now} /> : null}
          {/* One progress reading with its next step, the same one /passport shows with passport-me-layout on. */}
          <PassportProgressCard strength={strength} />
          {trackerOn ? (
            <VerificationTracker
              identityVerified={profile.identityVerified}
              employmentVerified={profile.employmentVerified}
              documentCount={documentCount}
              experiences={experiences}
              certifications={certifications}
              skills={skills}
              pendingChecks={pendingChecks}
            />
          ) : null}
          <DirectoryList>
            <DirectoryListItem>
              <div className="px-3 py-2.5 sm:px-4 sm:py-3.5">
                <h3 className="type-micro">Identity</h3>
                <p className="type-card mt-1.5 break-words">{profile.fullName}</p>
                <p className="mt-0.5 text-sm text-text-secondary">{profile.headline ?? "No headline yet"}</p>
                <p className="mt-2 line-clamp-4 whitespace-pre-line text-sm leading-6 text-text-secondary">
                  {profile.about ?? "No summary yet. Two or three lines on the work you do is enough."}
                </p>
                {profile.languages.length > 0 || profile.specialisation ? (
                  <dl className="mt-2.5 space-y-1 border-t border-border pt-2.5 text-sm">
                    {profile.languages.length > 0 ? (
                      <div className="flex gap-2">
                        <dt className="w-28 shrink-0 text-muted-foreground">Languages</dt>
                        <dd className="min-w-0 text-foreground">{profile.languages.join(", ")}</dd>
                      </div>
                    ) : null}
                    {profile.specialisation ? (
                      <div className="flex gap-2">
                        <dt className="w-28 shrink-0 text-muted-foreground">Specialisation</dt>
                        <dd className="min-w-0 text-foreground">{profile.specialisation}</dd>
                      </div>
                    ) : null}
                  </dl>
                ) : null}
              </div>
            </DirectoryListItem>
            <DirectoryListItem>
              <div className="px-3 py-2.5 sm:px-4 sm:py-3.5">
                <h3 className="type-micro">Verification</h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {flags.length === 0 ? (
                    <p className="text-sm leading-6 text-muted-foreground">
                      No completed checks yet. Documents stay private when submitted.
                    </p>
                  ) : (
                    flags.map((flag) => <VerificationBadge key={flag.kind} flag={flag} />)
                  )}
                </div>
                {checkRequests.length > 0 ? (
                  <ul aria-label="Checks you asked for" className="mt-3 space-y-1 border-t border-border pt-2.5 text-sm">
                    {checkRequests.map((request) => (
                      <li key={request.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="text-foreground">{CHECK_LABEL[request.kind] ?? "Check"}</span>
                        <span className="text-muted-foreground">
                          {CHECK_STATUS[request.status] ?? "Asked"}, asked on {formatDay(request.createdAt)}
                        </span>
                        {request.note ? <p className="w-full break-words text-text-secondary">{request.note}</p> : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </DirectoryListItem>
          </DirectoryList>
        </section>
      )}
      {current === "employment" && (
        <section className="space-y-3 sm:space-y-4">
          <SectionHead id="employment" action={<ProfileSectionEdit {...SECTION_BUTTON} kind="experience" label="Add experience" />} />
          {experiences.length === 0 ? (
            <EmptyState title="No experience yet" body="Self-declared roles stay here. Employer-confirmed roles are labelled when verified." />
          ) : (
            <DirectoryList>
              {experiences.map((e) => (
                <DirectoryListItem key={e.id}>
                  <PassportRoleRow experience={e} now={now} footer={roleFooters?.[e.id]} />
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
        </section>
      )}
      {current === "projects" && (
        <section className="space-y-3 sm:space-y-4">
          <SectionHead id="projects" action={<ProfileSectionEdit {...SECTION_BUTTON} kind="project" label="Add project" />} />
          {projects.length === 0 ? (
            <EmptyState title="No projects yet" body="Opted-in project contributions appear here." />
          ) : (
            <DirectoryList>
              {projects.map((p) => (
                <DirectoryListItem key={p.id}>
                  <ProjectCard project={p} />
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
        </section>
      )}
      {current === "skills" && (
        <section className="space-y-3 sm:space-y-4">
          <SectionHead id="skills" action={<ProfileSectionEdit {...SECTION_BUTTON} kind="skill" label="Add skill" />} />
          {skills.length === 0 ? (
            <EmptyState title="No skills yet" body="Verification levels are public; evidence files stay private." />
          ) : (
            <DirectoryList>
              {skills.map((s) => (
                <DirectoryListItem key={s.id}>
                  <div className={ROW}>
                    <div className="min-w-0 flex-1">
                      <p className="type-card break-words">{s.skillName}</p>
                      <p className="type-meta mt-0.5 text-muted-foreground">{SKILL_LEVEL_LABEL[s.verificationLevel]}</p>
                    </div>
                    {s.verificationLevel === "self_declared" ? (
                      <OwnerEntryActions
                        name={s.skillName}
                        edit={editableSkill(s)}
                        onDelete={removeSkill.bind(null, { id: s.id })}
                      />
                    ) : null}
                  </div>
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
        </section>
      )}
      {current === "services" && (
        <section className="space-y-3 sm:space-y-4">
          <SectionHead id="services" action={<ProfileSectionEdit {...SECTION_BUTTON} kind="service" label="Add service" />} />
          {services.length === 0 ? (
            <EmptyState title="No services listed" body="Add a service if clients should be able to request this work." />
          ) : (
            <DirectoryList>
              {services.map((item) => (
                <DirectoryListItem key={item.id}>
                  <div className={ROW}>
                    <div className="min-w-0 flex-1">
                      <p className="type-card break-words">{item.name}</p>
                      {item.description ? (
                        <p className="mt-0.5 line-clamp-1 text-sm text-text-secondary">{item.description}</p>
                      ) : null}
                      {item.locations.length > 0 ? (
                        <p className="type-meta mt-0.5 text-muted-foreground">{item.locations.join(", ")}</p>
                      ) : null}
                    </div>
                    <OwnerEntryActions
                      name={item.name}
                      edit={editableService(item)}
                      onDelete={removeProfileService.bind(null, { id: item.id })}
                    />
                  </div>
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
        </section>
      )}
      {current === "credentials" && (
        <section className="space-y-3 sm:space-y-4">
          <SectionHead id="credentials" action={<ProfileSectionEdit {...SECTION_BUTTON} kind="certification" label="Add credential" />} />
          {expiryOn ? <CredentialExpiryAlerts credentials={certifications} now={now} linkToSection={false} /> : null}
          {certifications.length === 0 ? (
            <EmptyState title="No public credentials yet" body="Choose which credentials are visible on your public passport." />
          ) : (
            CREDENTIAL_CATEGORIES.map((category) => {
              const items = certifications.filter((c) => c.category === category.id);
              if (items.length === 0) return null;
              return (
                <div key={category.id}>
                  <h3 className="type-micro mb-2">{category.label}</h3>
                  <DirectoryList>
                    {items.map((c) => (
                      <DirectoryListItem key={c.id}>
                        <div className="flex flex-wrap items-start justify-end gap-2 px-3.5 py-3 sm:flex-nowrap sm:px-4 sm:py-3.5">
                          <div className="min-w-0 flex-1 basis-56 sm:basis-0">
                            <CredentialCard credential={c} />
                            {expiryOn && c.verificationState !== "revoked" ? (
                              <div className="mt-1.5 empty:hidden">
                                <CredentialExpiryChip expiryDate={c.expiryDate} now={now} />
                              </div>
                            ) : null}
                          </div>
                          {/* A credential someone checked or is checking keeps its words: Remove only. */}
                          <OwnerEntryActions
                            name={c.name}
                            edit={editableCredential(c)}
                            onDelete={removeCertification.bind(null, { id: c.id })}
                          />
                        </div>
                      </DirectoryListItem>
                    ))}
                  </DirectoryList>
                </div>
              );
            })
          )}
        </section>
      )}
      {current === "education" && (
        <section className="space-y-3 sm:space-y-4">
          <SectionHead id="education" action={<ProfileSectionEdit {...SECTION_BUTTON} kind="education" label="Add education" />} />
          {education.length === 0 ? (
            <EmptyState title="No education or training yet" body="Add an institution or course when it is relevant to your work." />
          ) : (
            <DirectoryList>
              {education.map((item) => (
                <DirectoryListItem key={item.id}>
                  <div className={ROW}>
                    <div className="min-w-0 flex-1">
                      <p className="type-card break-words">{item.institution}</p>
                      <p className="mt-0.5 text-sm text-text-secondary">
                        {[item.qualification, item.course, item.fieldOfStudy].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <OwnerEntryActions
                      name={item.institution}
                      edit={editableEducation(item)}
                      onDelete={removeEducation.bind(null, { id: item.id })}
                    />
                  </div>
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
        </section>
      )}
      {current === "documents" && (
        <section className="space-y-3 sm:space-y-4">
          <SectionHead id="documents" />
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-4">
            <p className="flex gap-2.5 text-sm leading-6 text-text-secondary">
              <Lock className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
              KYC documents stay in private storage. The public QR passport only shows verification state.
            </p>
            <Button asChild className="h-11 shrink-0 sm:h-9">
              <Link href="/passport/documents">Open document vault</Link>
            </Button>
          </div>
        </section>
      )}
      {current === "references" && (
        <section className="space-y-3 sm:space-y-4">
          <SectionHead id="references" />
          {recommendations.length === 0 ? (
            <EmptyState title="No references yet" body="Ask someone you have worked with to write a short reference." />
          ) : (
            <DirectoryList>
              {recommendations.map((r) => (
                <DirectoryListItem key={r.id}>
                  <blockquote className="border-l-2 border-brand/30 px-3.5 py-3 text-sm leading-6 text-foreground sm:px-4 sm:py-3.5">
                    “{r.body}”
                    <footer className="mt-1.5 text-xs text-muted-foreground">{r.relationship}</footer>
                  </blockquote>
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
          {referencesExtra}
          <div className="rounded-lg border border-border bg-white p-3.5 sm:p-4">
            <AskRecommendationForm />
          </div>
        </section>
      )}
      {current === "availability" && (
        <section className="space-y-3 sm:space-y-4">
          <SectionHead id="availability" action={<ProfileSectionEdit {...SECTION_BUTTON} kind="availability" label="Edit availability" />} />
          <div className="rounded-lg border border-border bg-white px-3 py-2.5 sm:px-4 sm:py-3.5">
            <AvailabilityBadge status={profile.availabilityStatus} />
          </div>
        </section>
      )}
      {current === "evidence" && (
        <section className="space-y-3 sm:space-y-4">
          <SectionHead
            id="evidence"
            body={evidenceCopy?.intro}
            action={
              <>
                <ProfileSectionEdit {...SECTION_BUTTON} kind="evidence" label="Add work photo" />
                <ProfileSectionEdit {...SECTION_BUTTON} kind="skillFact" label="Add site skill" />
                <ProfileSectionEdit {...SECTION_BUTTON} kind="service" label="Add service" />
              </>
            }
          />
          {portfolio.length === 0 && facts.length === 0 && evidence.length === 0 ? (
            <EmptyState
              title="Claimed evidence"
              body={evidenceCopy?.empty ?? "Photos and site skills stay claimed until a supervisor or the Tatva team confirms them — never verified on their own."}
            />
          ) : (
            <div className="space-y-4 sm:space-y-5">
              {portfolio.length > 0 ? (
                <div>
                  <h3 className="type-micro mb-2">Work photos</h3>
                  <ul className="grid gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
                    {portfolio.map((item) => (
                      <li key={item.id} className="min-w-0">
                        <PassportWorkPhotoCard item={item} footer={photoFooters?.[item.id]} className="h-full" />
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {facts.length > 0 ? (
                <div>
                  <h3 className="type-micro mb-2">Site skills</h3>
                  <DirectoryList>
                    {facts.map((fact) => (
                      <DirectoryListItem key={fact.id}>
                        <div className={ROW}>
                          <div className="min-w-0 flex-1">
                            <p className="type-card break-words">{fact.skill_name}</p>
                            {fact.proficiency || fact.years_experience ? (
                              <p className="mt-0.5 text-sm text-text-secondary">
                                {[fact.proficiency, fact.years_experience ? `${fact.years_experience} yrs` : null]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            ) : null}
                            <div className="mt-1.5">
                              <TrustLabel verified={fact.verified_projects > 0}>
                                {fact.verified_projects > 0
                                  ? `${fact.verified_projects} verified projects`
                                  : "Claimed"}
                              </TrustLabel>
                            </div>
                          </div>
                          {fact.verified_projects === 0 ? (
                            <OwnerEntryActions
                              name={fact.skill_name}
                              edit={editableSkillFact(fact)}
                              onDelete={removeSkillFact.bind(null, { id: fact.id })}
                            />
                          ) : null}
                        </div>
                      </DirectoryListItem>
                    ))}
                  </DirectoryList>
                </div>
              ) : null}
              {evidence.length > 0 ? (
                <div>
                  <h3 className="type-micro mb-2">Evidence items</h3>
                  <ul className="space-y-2">
                    {evidence.map((item) => {
                      const trust = evidenceTrustLabel({
                        verificationState: item.verificationState,
                        hasMedia: Boolean(item.mediaPath),
                        operatorVerified: item.verificationState === "verified",
                      });
                      const src = publicMediaUrl(item.mediaPath);
                      return (
                        <li key={item.id} className="overflow-hidden rounded-lg border border-border bg-white text-sm">
                          {src ? (
                            <PhotoFrame src={src} alt={item.note ?? "Evidence"} className="aspect-[16/9] w-full" fallback={false} />
                          ) : null}
                          <div className="flex items-start justify-between gap-3 p-3 sm:p-4">
                            <div className="min-w-0">
                              <p className="type-card break-words">{item.note ?? item.claimKind}</p>
                              <div className="mt-1.5 sm:mt-2">
                                <TrustLabel verified={item.verificationState === "verified"}>{trust.label}</TrustLabel>
                              </div>
                              <p className="mt-1 text-xs leading-5 text-muted-foreground sm:mt-1.5">{trust.detail}</p>
                            </div>
                            {item.verificationState !== "verified" ? (
                              <OwnerDeleteButton
                                name={item.note ?? "this evidence"}
                                onDelete={removeEvidenceItem.bind(null, { id: item.id })}
                              />
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
