import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ChevronLeft, FileLock2, Lock, MapPin, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { ProjectCard } from "@/components/cards/entity-cards";
import { CredentialCard } from "@/components/identity/credential-card";
import { OwnerEntryActions } from "@/components/identity/owner-entry-actions";
import { AvailabilityBadge, VerificationBadge } from "@/components/identity/verification";
import { EmptyState } from "@/components/states/empty-state";
import { CredentialExpiryAlerts, CredentialExpiryChip } from "@/features/passport/credential-expiry-alerts";
import {
  PassportEducationRow,
  PassportEvidenceCard,
  PassportRoleRow,
  PassportServiceRow,
  PassportSiteSkillRow,
  PassportSkillRow,
  PassportWorkPhotoCard,
} from "@/features/passport/passport-entries";
import type { PassportMeData } from "@/features/passport/passport-me-data";
import { pendingCheckKinds } from "@/features/passport/passport-me-model";
import { TatvaOpsProjectsPanel } from "@/features/passport/tatva-ops-projects";
import { VerificationTracker } from "@/features/passport/verification-tracker";
import { ProfileSectionEdit } from "@/features/profile/profile-edit";
import { AskRecommendationForm } from "@/features/profile/recommend-request";
import { removeCertification } from "@/lib/actions/profile";
import { editableCredential } from "@/lib/data/profile-write";
import { AVAILABILITY_COPY } from "@/lib/domain/availability";
import { CREDENTIAL_CATEGORIES } from "@/lib/domain/credentials";
import { formatMonths, sortExperiencesForTimeline, totalExperienceMonths } from "@/lib/domain/profile-durations";
import { PASSPORT_ME_SECTION_LABEL, type PassportMeSection } from "@/lib/domain/passport-ui-helpers";
import { flagsFromEvidence, type VerificationFlag } from "@/lib/domain/verification";
import type { PublicProfile } from "@/lib/types/identity";

/*
 * One section of the member's own passport, opened from the switcher: a back link to the
 * overview (phones), the section title, its single "Add" action and the entries. Each page
 * renders the edit window of its own kind once, so `?edit=<kind>` links land on it.
 */

/** Mount points for other features (work confirmations): content keyed by role or photo id. */
export type PassportEntrySlots = {
  /** Under a role's labels, keyed by experience id. */
  roleFooters?: Readonly<Record<string, ReactNode>>;
  /** Under a work photo's labels, keyed by work_portfolio_items id. */
  photoFooters?: Readonly<Record<string, ReactNode>>;
  /** After the references list, before the ask form ("Confirmations you gave"). */
  referencesExtra?: ReactNode;
  /**
   * Evidence wording while work confirmations by link are live: the section intro and the
   * empty-state line. Left out, the usual wording shows.
   */
  evidenceCopy?: { intro: string; empty: string };
};

const INTRO: Record<PassportMeSection, string> = {
  employment: "Roles you add are labelled Self declared. A role the organisation confirms is labelled Organisation verified.",
  skills: "Each skill shows how it is backed: self declared, endorsed by people, or verified.",
  evidence: "Work photos, site skills and other proof of your work. Each stays Claimed until a check confirms it.",
  projects: "Projects you opted into as a contributor. When an organisation names you on one, it waits for your answer on the overview.",
  credentials: "Licences, certificates and training on your public passport. Files stay private; people see each credential's status.",
  references: "Written by people you have worked with.",
  education: "Courses and training. Optional, and worth adding when it relates to your work.",
  services: "Work clients can request from you directly.",
  availability: "What you are open to right now, and where you work.",
  checks: "A person from Tatva reviews each check you request. Nothing is marked verified until then, and your documents never show on your passport.",
  documents: "Private files for verification. They never show on your public passport.",
};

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

const ADD = { variant: "default", size: "touch", className: "gap-1.5", icon: <Plus aria-hidden /> } as const;

function formatDay(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

/** A list the page could not read: said plainly, never shown as empty. */
function ReadNotice({ what }: Readonly<{ what: string }>) {
  return (
    <p className="rounded-xl border border-dashed border-border-strong bg-white/70 px-3.5 py-3 text-sm leading-6 text-text-secondary" role="status">
      Couldn&apos;t load {what} just now. Refresh the page to try again.
    </p>
  );
}

function SubHead({ id, children, action }: Readonly<{ id: string; children: ReactNode; action?: ReactNode }>) {
  return (
    <div className="mb-2 flex min-h-9 items-center justify-between gap-3">
      <h2 id={id} className="type-micro">
        {children}
      </h2>
      {action}
    </div>
  );
}

function SectionAction({ section }: Readonly<{ section: PassportMeSection }>) {
  switch (section) {
    case "employment":
      return <ProfileSectionEdit {...ADD} kind="experience" label="Add a role" />;
    case "skills":
      return <ProfileSectionEdit {...ADD} kind="skill" label="Add a skill" />;
    case "evidence":
      return <ProfileSectionEdit {...ADD} kind="evidence" label="Add a work photo" />;
    case "projects":
      return <ProfileSectionEdit {...ADD} kind="project" label="Add a project" />;
    case "credentials":
      return <ProfileSectionEdit {...ADD} kind="certification" label="Add a credential" />;
    case "education":
      return <ProfileSectionEdit {...ADD} kind="education" label="Add training" />;
    case "services":
      return <ProfileSectionEdit {...ADD} kind="service" label="Add a service" />;
    case "availability":
      return <ProfileSectionEdit {...ADD} icon={null} kind="availability" label="Change" />;
    case "checks":
      return <ProfileSectionEdit {...ADD} icon={null} kind="verification" label="Request a check" />;
    case "references":
      return (
        <Button asChild size="touch" className="gap-1.5">
          <a href="#ask-reference">
            <Plus aria-hidden />
            Ask for one
          </a>
        </Button>
      );
    case "documents":
      return (
        <Button asChild size="touch" className="gap-1.5">
          <Link href="/passport/documents">
            Open the vault
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      );
  }
}

/**
 * Phones: "‹ Passport" and the section's one action on the first line, the title under them.
 * lg (the rail is the way back): the title with the action beside it. The action renders once,
 * because it may be the page's only copy of an edit window.
 */
function SectionHeader({ section, intro }: Readonly<{ section: PassportMeSection; intro?: string }>) {
  return (
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 lg:items-end lg:gap-y-0">
      <Link
        href="/passport"
        className="col-start-1 row-start-1 -ml-2 inline-flex min-h-11 w-fit items-center gap-0.5 rounded-lg pr-2 pl-1 text-sm font-medium text-text-secondary transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
      >
        <ChevronLeft className="size-5" aria-hidden />
        Passport
      </Link>
      <div className="col-start-2 row-start-1 justify-self-end lg:row-start-2">
        <SectionAction section={section} />
      </div>
      <div className="col-span-2 row-start-2 min-w-0 lg:col-span-1 lg:col-start-1">
        <h1 className="type-title">{PASSPORT_ME_SECTION_LABEL[section]}</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-text-secondary">{intro ?? INTRO[section]}</p>
      </div>
    </header>
  );
}

export function PassportMeSectionPage({
  section,
  profile,
  data,
  now,
  expiryOn,
  trackerOn,
  slots = {},
}: Readonly<{
  section: PassportMeSection;
  profile: PublicProfile;
  data: PassportMeData;
  now: Date;
  /** passport-credential-expiry-alerts */
  expiryOn: boolean;
  /** passport-verification-tracker */
  trackerOn: boolean;
  slots?: PassportEntrySlots;
}>) {
  return (
    <div className="space-y-4 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300 sm:space-y-5">
      <SectionHeader section={section} intro={section === "evidence" ? slots.evidenceCopy?.intro : undefined} />
      <SectionBody
        section={section}
        profile={profile}
        data={data}
        now={now}
        expiryOn={expiryOn}
        trackerOn={trackerOn}
        slots={slots}
      />
    </div>
  );
}

function SectionBody({
  section,
  profile,
  data,
  now,
  expiryOn,
  trackerOn,
  slots,
}: Readonly<{
  section: PassportMeSection;
  profile: PublicProfile;
  data: PassportMeData;
  now: Date;
  expiryOn: boolean;
  trackerOn: boolean;
  slots: PassportEntrySlots;
}>) {
  switch (section) {
    case "employment":
      return <EmploymentBody data={data} now={now} slots={slots} />;
    case "skills":
      if (data.skills.failed) return <ReadNotice what="your skills" />;
      if (data.skills.data.length === 0) {
        return <EmptyState title="No skills yet" body="Add the trade or skill people search for when they need someone like you." />;
      }
      return (
        <DirectoryList aria-label="Your skills">
          {data.skills.data.map((skill) => (
            <DirectoryListItem key={skill.id}>
              <PassportSkillRow skill={skill} />
            </DirectoryListItem>
          ))}
        </DirectoryList>
      );
    case "evidence":
      return <EvidenceBody data={data} slots={slots} />;
    case "projects":
      return (
        <>
          {data.projects.failed ? (
            <ReadNotice what="your projects" />
          ) : data.projects.data.length === 0 ? (
            <EmptyState
              title="No projects yet"
              body="Add a project you worked on. When an organisation names you on one, you can accept it from the overview."
            />
          ) : (
            <DirectoryList aria-label="Your projects">
              {data.projects.data.map((project) => (
                <DirectoryListItem key={project.id}>
                  <ProjectCard project={project} />
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
          {data.tatva ? <TatvaOpsProjectsPanel projects={data.tatva.projects} source={data.tatva.source} /> : null}
        </>
      );
    case "credentials":
      return <CredentialsBody data={data} now={now} expiryOn={expiryOn} />;
    case "references":
      return (
        <>
          {data.recommendations.failed ? (
            <ReadNotice what="your references" />
          ) : data.recommendations.data.length === 0 ? (
            <EmptyState title="No references yet" body="Ask someone you have worked with to write a few lines about your work." />
          ) : (
            <DirectoryList aria-label="Your references">
              {data.recommendations.data.map((reference) => (
                <DirectoryListItem key={reference.id}>
                  <blockquote className="border-l-2 border-brand/30 px-3.5 py-3 text-sm leading-6 text-foreground sm:px-4 sm:py-3.5">
                    &ldquo;{reference.body}&rdquo;
                    {reference.relationship ? (
                      <footer className="mt-1.5 text-xs text-muted-foreground">{reference.relationship}</footer>
                    ) : null}
                  </blockquote>
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
          {slots.referencesExtra}
          <section
            id="ask-reference"
            aria-labelledby="ask-reference-heading"
            className="scroll-mt-24 rounded-xl border border-border bg-white p-3.5 shadow-[var(--shadow-xs)] sm:p-4"
          >
            <h2 id="ask-reference-heading" className="type-card">
              Ask for a reference
            </h2>
            <p className="mt-0.5 mb-3 text-sm leading-6 text-text-secondary">
              They get a request to write about work they saw you do. Nothing shows until they write it.
            </p>
            <AskRecommendationForm />
          </section>
        </>
      );
    case "education":
      if (data.education.failed) return <ReadNotice what="your education and training" />;
      if (data.education.data.length === 0) {
        return <EmptyState title="No education or training yet" body="Courses and on-the-job training count. Add them when they relate to your work." />;
      }
      return (
        <DirectoryList aria-label="Your education and training">
          {data.education.data.map((item) => (
            <DirectoryListItem key={item.id}>
              <PassportEducationRow item={item} />
            </DirectoryListItem>
          ))}
        </DirectoryList>
      );
    case "services":
      if (data.services.failed) return <ReadNotice what="your services" />;
      if (data.services.data.length === 0) {
        return <EmptyState title="No services listed" body="Add a service when clients should be able to request this work from you." />;
      }
      return (
        <DirectoryList aria-label="Your services">
          {data.services.data.map((service) => (
            <DirectoryListItem key={service.id}>
              <PassportServiceRow service={service} />
            </DirectoryListItem>
          ))}
        </DirectoryList>
      );
    case "availability":
      return <AvailabilityBody profile={profile} />;
    case "checks":
      return <ChecksBody profile={profile} data={data} trackerOn={trackerOn} />;
    case "documents":
      return (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-white p-3.5 shadow-[var(--shadow-xs)] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-4">
          <p className="flex gap-2.5 text-sm leading-6 text-text-secondary">
            <Lock className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
            {vaultLine(data.documentCount)} The public passport only shows whether a check is complete.
          </p>
        </div>
      );
  }
}

function vaultLine(count: number | null) {
  if (count === null) return "Your files stay in private storage.";
  if (count === 0) return "No files in your vault yet.";
  return count === 1 ? "1 file is in private storage." : `${count} files are in private storage.`;
}

function EmploymentBody({ data, now, slots }: Readonly<{ data: PassportMeData; now: Date; slots: PassportEntrySlots }>) {
  if (data.experiences.failed) return <ReadNotice what="your roles" />;
  const roles = data.experiences.data;
  if (roles.length === 0) {
    return <EmptyState title="No roles yet" body="Add where you work or have worked, and what you did there." />;
  }
  const worked = formatMonths(totalExperienceMonths(roles, now));
  return (
    <div className="space-y-2">
      {worked ? (
        <p className="type-meta px-0.5">
          {worked} of work across {roles.length === 1 ? "1 role" : `${roles.length} roles`}, from the dates you entered
        </p>
      ) : null}
      <DirectoryList aria-label="Your roles">
        {sortExperiencesForTimeline(roles, now).map((experience) => (
          <DirectoryListItem key={experience.id}>
            <PassportRoleRow experience={experience} now={now} footer={slots.roleFooters?.[experience.id]} />
          </DirectoryListItem>
        ))}
      </DirectoryList>
    </div>
  );
}

function EvidenceBody({ data, slots }: Readonly<{ data: PassportMeData; slots: PassportEntrySlots }>) {
  const photos = data.portfolio;
  const facts = data.facts;
  const evidence = data.evidence;
  return (
    <div className="space-y-5 sm:space-y-6">
      <section aria-labelledby="evidence-photos">
        <SubHead id="evidence-photos">Work photos</SubHead>
        {photos.failed ? (
          <ReadNotice what="your work photos" />
        ) : photos.data.length === 0 ? (
          <EmptyState title="No work photos yet" body="A clear photo of finished work, with where it was, is the strongest proof you can add." />
        ) : (
          <ul className="grid gap-2.5 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
            {photos.data.map((item) => (
              <li key={item.id} className="min-w-0">
                <PassportWorkPhotoCard item={item} footer={slots.photoFooters?.[item.id]} className="h-full" />
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="evidence-site-skills">
        <SubHead
          id="evidence-site-skills"
          action={<ProfileSectionEdit kind="skillFact" label="Add a site skill" variant="ghost" size="touch" icon={<Plus aria-hidden />} className="gap-1.5 text-brand" />}
        >
          Site skills
        </SubHead>
        {facts.failed ? (
          <ReadNotice what="your site skills" />
        ) : facts.data.length === 0 ? (
          <p className="rounded-xl border border-border bg-white px-3.5 py-3 text-sm leading-6 text-muted-foreground">
            None yet. A site skill records a skill with the years and tools behind it.
          </p>
        ) : (
          <DirectoryList aria-label="Your site skills">
            {facts.data.map((fact) => (
              <DirectoryListItem key={fact.id}>
                <PassportSiteSkillRow fact={fact} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        )}
      </section>
      {evidence.failed ? (
        <section aria-labelledby="evidence-items">
          <SubHead id="evidence-items">Other evidence</SubHead>
          <ReadNotice what="your other evidence" />
        </section>
      ) : evidence.data.length > 0 ? (
        <section aria-labelledby="evidence-items">
          <SubHead id="evidence-items">Other evidence</SubHead>
          <ul className="grid gap-2.5 sm:grid-cols-2 sm:gap-3">
            {evidence.data.map((item) => (
              <li key={item.id} className="min-w-0">
                <PassportEvidenceCard item={item} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function CredentialsBody({ data, now, expiryOn }: Readonly<{ data: PassportMeData; now: Date; expiryOn: boolean }>) {
  if (data.certifications.failed) return <ReadNotice what="your credentials" />;
  const credentials = data.certifications.data;
  return (
    <>
      {expiryOn ? <CredentialExpiryAlerts credentials={credentials} now={now} linkToSection={false} /> : null}
      {credentials.length === 0 ? (
        <EmptyState
          title="No credentials yet"
          body="Add a licence, certificate or safety training. It is labelled as what you submitted until it is checked."
        />
      ) : (
        CREDENTIAL_CATEGORIES.map((category) => {
          const items = credentials.filter((credential) => credential.category === category.id);
          if (items.length === 0) return null;
          return (
            <section key={category.id} aria-labelledby={`credentials-${category.id}`}>
              <SubHead id={`credentials-${category.id}`}>{category.label}</SubHead>
              <DirectoryList>
                {items.map((credential) => (
                  <DirectoryListItem key={credential.id}>
                    <div className="flex flex-wrap items-start justify-end gap-2 px-3.5 py-3 sm:flex-nowrap sm:px-4 sm:py-3.5">
                      <div className="min-w-0 flex-1 basis-56 sm:basis-0">
                        <CredentialCard credential={credential} />
                        {expiryOn && credential.verificationState !== "revoked" ? (
                          <div className="mt-1.5 empty:hidden">
                            <CredentialExpiryChip expiryDate={credential.expiryDate} now={now} />
                          </div>
                        ) : null}
                      </div>
                      {/* A credential someone checked or is checking keeps its words: Remove only. */}
                      <OwnerEntryActions
                        name={credential.name}
                        edit={editableCredential(credential)}
                        onDelete={removeCertification.bind(null, { id: credential.id })}
                      />
                    </div>
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            </section>
          );
        })
      )}
    </>
  );
}

function AvailabilityBody({ profile }: Readonly<{ profile: PublicProfile }>) {
  // A status the app does not know yet shows the badge's own fallback and no hint.
  const copy = Object.prototype.hasOwnProperty.call(AVAILABILITY_COPY, profile.availabilityStatus)
    ? AVAILABILITY_COPY[profile.availabilityStatus]
    : null;
  const place = [profile.locality, profile.city, profile.state].filter(Boolean).join(", ");
  return (
    <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-white shadow-[var(--shadow-xs)]">
      <div className="px-3.5 py-3.5 sm:px-4">
        <p className="type-micro">Right now</p>
        <div className="mt-2">
          <AvailabilityBadge status={profile.availabilityStatus} />
        </div>
        {copy?.hint ? <p className="mt-2 text-sm leading-6 text-text-secondary">{copy.hint}</p> : null}
      </div>
      <div className="px-3.5 py-3.5 sm:px-4">
        <p className="type-micro">Where you work</p>
        <p className="mt-1.5 flex items-center gap-1.5 text-sm text-foreground">
          <MapPin className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          {place || <span className="text-muted-foreground">No work city yet. Openings and searches use it.</span>}
        </p>
      </div>
    </div>
  );
}

function ChecksBody({ profile, data, trackerOn }: Readonly<{ profile: PublicProfile; data: PassportMeData; trackerOn: boolean }>) {
  const flags: VerificationFlag[] = flagsFromEvidence({
    profile,
    skills: data.skills.data,
    certifications: data.certifications.data,
    projects: data.projects.data,
  });
  return (
    <>
      {trackerOn ? (
        <VerificationTracker
          identityVerified={profile.identityVerified}
          employmentVerified={profile.employmentVerified}
          documentCount={data.documentCount}
          experiences={data.experiences.data}
          certifications={data.certifications.data}
          skills={data.skills.data}
          pendingChecks={pendingCheckKinds(data.checkRequests)}
          className="rounded-xl shadow-[var(--shadow-xs)]"
        />
      ) : (
        <section aria-labelledby="checks-on-record" className="rounded-xl border border-border bg-white p-3.5 shadow-[var(--shadow-xs)] sm:p-4">
          <h2 id="checks-on-record" className="type-micro">
            On your passport
          </h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {flags.map((flag) => (
              <VerificationBadge key={flag.kind} flag={flag} />
            ))}
          </div>
        </section>
      )}
      {data.checkRequests.length > 0 ? (
        <section aria-labelledby="checks-asked" className="rounded-xl border border-border bg-white shadow-[var(--shadow-xs)]">
          <h2 id="checks-asked" className="type-micro px-3.5 pt-3.5 sm:px-4">
            Checks you asked for
          </h2>
          <ul className="mt-2 divide-y divide-border">
            {data.checkRequests.map((request) => {
              const day = formatDay(request.createdAt);
              return (
                <li key={request.id} className="px-3.5 py-3 text-sm sm:px-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <span className="font-medium text-foreground">{CHECK_LABEL[request.kind] ?? "Check"}</span>
                    <span className="text-muted-foreground">
                      {CHECK_STATUS[request.status] ?? "Asked"}
                      {day ? `, asked on ${day}` : null}
                    </span>
                  </div>
                  {request.note ? (
                    <div className="mt-2 rounded-lg bg-surface-muted/70 px-3 py-2">
                      <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                        <Lock className="size-3" aria-hidden />
                        Note from the reviewer · only you see it
                      </p>
                      <p className="mt-0.5 break-words text-text-secondary">{request.note}</p>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
      <Link
        href="/passport/documents"
        className="flex min-h-11 items-center gap-3 rounded-xl border border-border bg-white px-3.5 py-3 text-sm shadow-[var(--shadow-xs)] transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-4"
      >
        <FileLock2 className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-foreground">Private documents</span>
          <span className="block text-xs leading-5 text-muted-foreground">Files you keep for checks. Never shown on your passport.</span>
        </span>
        <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </>
  );
}
