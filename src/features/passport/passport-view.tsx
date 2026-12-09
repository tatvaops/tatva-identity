import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, Lock, QrCode } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PassportStrength, ProjectCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { CredentialCard } from "@/components/identity/credential-card";
import { EmptyState } from "@/components/states/empty-state";
import { ProfileSectionEdit } from "@/features/profile/profile-edit";
import { AskRecommendationForm } from "@/features/profile/recommend-request";
import { OwnerDeleteButton } from "@/components/identity/owner-delete-button";
import { PhotoFrame } from "@/components/identity/media-photo";
import {
  removeCertification,
  removeEducation,
  removeEvidenceItem,
  removeExperience,
  removePortfolioItem,
  removeProfileService,
  removeSkill,
  removeSkillFact,
} from "@/lib/actions/profile";
import { AvailabilityBadge, VerificationBadge } from "@/components/identity/verification";
import { calculatePassportStrength } from "@/lib/domain/passport-strength";
import { passportNextActions } from "@/lib/domain/passport-next";
import { CREDENTIAL_CATEGORIES } from "@/lib/domain/credentials";
import { flagsFromEvidence, headerFlags, SKILL_LEVEL_LABEL } from "@/lib/domain/verification";
import { resolvePassportSection } from "@/lib/domain/passport-workspace";
import { evidenceTrustLabel } from "@/lib/domain/evidence";
import { publicMediaUrl } from "@/lib/media/public-url";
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
  employment: { title: "Employment", body: "Self-declared roles stay here. Verified work history comes from Vertex." },
  skills: { title: "Skills", body: "Skill verification levels are public; evidence files are not." },
  services: { title: "Services", body: "Work clients can request from you directly." },
  projects: { title: "Projects", body: "Projects you opted into as a contributor." },
  credentials: { title: "Credentials", body: "Credential wallet. Files stay private." },
  education: { title: "Education", body: "Education and training records. Certifications can also live in Credentials." },
  references: { title: "References", body: "Written by people you have worked with." },
  availability: { title: "Availability", body: "What you are open to right now." },
  evidence: { title: "Evidence", body: "Work photos and skill facts stay claimed until a supervisor or operator confirms them." },
  documents: { title: "Documents", body: "Private files for verification. Never shown on your public passport." },
};

function SectionHead({ id, action }: { id: string; action?: ReactNode }) {
  const copy = SECTION_COPY[id];
  if (!copy) return null;
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="type-section">{copy.title}</h2>
        <p className="mt-1 text-sm leading-6 text-text-secondary">{copy.body}</p>
      </div>
      {action ? <div className="flex flex-wrap items-center gap-1">{action}</div> : null}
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

const ROW = "surface-card flex items-start justify-between gap-3 p-4 text-sm sm:p-5";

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

export function PassportView({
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
}: {
  profile: PublicProfile;
  section?: string;
  experiences: Experience[];
  skills: ProfileSkill[];
  certifications: ProfileCertification[];
  projects: NetworkProject[];
  recommendations: RecommendationRow[];
  education?: ProfileEducation[];
  portfolio?: Array<{
    id: string;
    image_url: string;
    caption: string | null;
    work_category: string | null;
    location: string | null;
    supervisor_verified: boolean;
    brand_verified: boolean;
  }>;
  facts?: Array<{
    id: string;
    skill_name: string;
    proficiency: string | null;
    years_experience: number | null;
    verified_projects: number;
  }>;
  services?: ProfileService[];
  evidence?: EvidenceItem[];
}) {
  const strength = calculatePassportStrength({
    identityVerified: profile.identityVerified,
    employmentVerified: profile.employmentVerified,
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
  });
  const next = passportNextActions({
    profile,
    skillCount: skills.length,
    projectCount: projects.length,
    experienceCount: experiences.length,
    credentialCount: certifications.length,
    educationCount: education.length,
  });
  const current = resolvePassportSection(section);
  const flags = headerFlags(flagsFromEvidence({ profile, skills, certifications, projects }));

  return (
    <div className="space-y-5">
      <header className="surface-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <p className="type-micro flex items-center gap-1.5">
            <Lock className="size-3" aria-hidden />
            Private workspace
          </p>
          <h1 className="type-page mt-2">Professional passport</h1>
          <p className="mt-1.5 text-sm leading-6 text-text-secondary">
            Edit what goes on your passport. The public QR passport lives at{" "}
            <Link
              className="break-all font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
              href={`/passport/${profile.handle}`}
            >
              /passport/{profile.handle}
            </Link>
          </p>
        </div>
        <Button asChild variant="outline" className="h-11 shrink-0 sm:h-9">
          <Link href={`/passport/${profile.handle}`}>
            <QrCode aria-hidden />
            View public passport
          </Link>
        </Button>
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
      </nav>
      {current === "identity" && (
        <section className="space-y-4">
          <SectionHead id="identity" />
          <PassportStrength completeness={strength.completeness} components={strength.components} />
          {next.length > 0 ? (
            <Card className="p-5">
              <h3 className="type-card">Recommended next</h3>
              <ul className="mt-3 divide-y divide-border">
                {next.map((item) => (
                  <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                    <Link
                      href={item.href}
                      className="inline-flex items-center gap-1 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                    >
                      {item.title}
                      <ArrowUpRight className="size-3.5" aria-hidden />
                    </Link>
                    <p className="mt-0.5 text-sm leading-6 text-muted-foreground">{item.why}</p>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-5">
              <h3 className="type-micro">Identity</h3>
              <p className="type-card mt-2 break-words">{profile.fullName}</p>
              <p className="mt-0.5 text-sm text-text-secondary">{profile.headline ?? "No headline yet"}</p>
              {profile.languages.length > 0 || profile.specialisation ? (
                <dl className="mt-3 space-y-1.5 border-t border-border pt-3 text-sm">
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
            </Card>
            <Card className="p-5">
              <h3 className="type-micro">Verification</h3>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {flags.length === 0 ? (
                  <p className="text-sm leading-6 text-muted-foreground">
                    No completed checks yet. Documents stay private when submitted.
                  </p>
                ) : (
                  flags.map((flag) => <VerificationBadge key={flag.kind} flag={flag} />)
                )}
              </div>
            </Card>
          </div>
        </section>
      )}
      {current === "employment" && (
        <section className="space-y-4">
          <SectionHead id="employment" action={<ProfileSectionEdit kind="experience" label="Add experience" />} />
          {experiences.length === 0 ? (
            <EmptyState title="No experience yet" body="Self-declared roles stay here. Verified work history comes from Vertex." />
          ) : (
            <ul className="space-y-2">
              {experiences.map((e) => (
                <li key={e.id} className={ROW}>
                  <div className="min-w-0">
                    <p className="type-card break-words">{e.title}</p>
                    <p className="mt-0.5 text-text-secondary">{e.organisationNameText}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {e.isCurrent ? <TrustLabel verified={false}>Current</TrustLabel> : null}
                      <TrustLabel verified={e.source === "organisation_verified"}>
                        {e.source === "organisation_verified" ? "Organisation verified" : "Self declared"}
                      </TrustLabel>
                    </div>
                  </div>
                  {e.source === "self_declared" ? (
                    <OwnerDeleteButton onDelete={() => removeExperience({ id: e.id })} />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {current === "projects" && (
        <section className="space-y-4">
          <SectionHead id="projects" action={<ProfileSectionEdit kind="project" label="Add project" />} />
          {projects.length === 0 ? (
            <EmptyState title="No projects yet" body="Opted-in contributions appear here." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {projects.map((p) => (
                <ProjectCard key={p.id} project={p} />
              ))}
            </div>
          )}
        </section>
      )}
      {current === "skills" && (
        <section className="space-y-4">
          <SectionHead id="skills" action={<ProfileSectionEdit kind="skill" label="Add skill" />} />
          {skills.length === 0 ? (
            <EmptyState title="No skills yet" body="Skill verification levels are public; evidence files are not." />
          ) : (
            <Card className="p-4 sm:p-5">
              <ul className="flex flex-wrap gap-2">
                {skills.map((s) => (
                  <li
                    key={s.id}
                    className="inline-flex min-h-11 items-center gap-1 rounded-md border border-border bg-white py-1 pl-3 pr-1 text-sm"
                  >
                    <span className="font-medium text-foreground">{s.skillName}</span>
                    <span className="text-muted-foreground">· {SKILL_LEVEL_LABEL[s.verificationLevel]}</span>
                    {s.verificationLevel === "self_declared" ? (
                      <OwnerDeleteButton onDelete={() => removeSkill({ id: s.id })} />
                    ) : (
                      <span className="pr-2" />
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      )}
      {current === "services" && (
        <section className="space-y-4">
          <SectionHead id="services" action={<ProfileSectionEdit kind="service" label="Add service" />} />
          {services.length === 0 ? (
            <EmptyState title="No services listed" body="Add a service if clients should be able to request this work from you." />
          ) : (
            <ul className="space-y-2">
              {services.map((item) => (
                <li key={item.id} className={ROW}>
                  <div className="min-w-0">
                    <p className="type-card break-words">{item.name}</p>
                    {item.description ? <p className="mt-0.5 text-text-secondary">{item.description}</p> : null}
                    {item.locations.length > 0 ? (
                      <p className="mt-1.5 text-xs text-muted-foreground">{item.locations.join(", ")}</p>
                    ) : null}
                  </div>
                  <OwnerDeleteButton onDelete={() => removeProfileService({ id: item.id })} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {current === "credentials" && (
        <section className="space-y-4">
          <SectionHead id="credentials" action={<ProfileSectionEdit kind="certification" label="Add credential" />} />
          {certifications.length === 0 ? (
            <EmptyState title="No public credentials yet" body="Choose which credentials are visible on the public passport." />
          ) : (
            CREDENTIAL_CATEGORIES.map((category) => {
              const items = certifications.filter((c) => c.category === category.id);
              if (items.length === 0) return null;
              return (
                <div key={category.id}>
                  <h3 className="type-micro mb-2">{category.label}</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {items.map((c) => (
                      <div key={c.id} className="space-y-1">
                        <CredentialCard credential={c} />
                        <div className="flex justify-end">
                          <OwnerDeleteButton onDelete={() => removeCertification({ id: c.id })} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}
      {current === "education" && (
        <section className="space-y-4">
          <SectionHead id="education" action={<ProfileSectionEdit kind="education" label="Add education" />} />
          {education.length === 0 ? (
            <EmptyState title="No education or training yet" body="Add an institution or course when it is relevant to the work you do." />
          ) : (
            <ul className="space-y-2">
              {education.map((item) => (
                <li key={item.id} className={ROW}>
                  <div className="min-w-0">
                    <p className="type-card break-words">{item.institution}</p>
                    <p className="mt-0.5 text-text-secondary">
                      {[item.qualification, item.course, item.fieldOfStudy].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <OwnerDeleteButton onDelete={() => removeEducation({ id: item.id })} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {current === "documents" && (
        <section className="space-y-4">
          <SectionHead id="documents" />
          <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex gap-2.5 text-sm leading-6 text-text-secondary">
              <Lock className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
              KYC documents stay in private storage. The public QR passport only shows verification state.
            </p>
            <Button asChild className="h-11 shrink-0 sm:h-9">
              <Link href="/passport/documents">Open document vault</Link>
            </Button>
          </Card>
        </section>
      )}
      {current === "references" && (
        <section className="space-y-4">
          <SectionHead id="references" />
          <Card className="space-y-4 p-5 text-sm">
              {recommendations.length === 0 ? (
                <p className="text-muted-foreground">No references yet. Ask someone you have worked with.</p>
              ) : (
                <ul className="space-y-4">
                  {recommendations.map((r) => (
                    <li key={r.id}>
                      <blockquote className="border-l-2 border-brand/30 pl-4 leading-6 text-foreground">
                        “{r.body}”
                        <footer className="mt-1.5 text-xs text-muted-foreground">{r.relationship}</footer>
                      </blockquote>
                    </li>
                  ))}
                </ul>
              )}
              <div className="border-t border-border pt-4">
                <AskRecommendationForm />
              </div>
          </Card>
        </section>
      )}
      {current === "availability" && (
        <section className="space-y-4">
          <SectionHead id="availability" action={<ProfileSectionEdit kind="availability" label="Edit availability" />} />
          <Card className="p-5">
            <AvailabilityBadge status={profile.availabilityStatus} />
          </Card>
        </section>
      )}
      {current === "evidence" && (
        <section className="space-y-4">
          <SectionHead
            id="evidence"
            action={
              <>
                <ProfileSectionEdit kind="evidence" label="Add work photo" />
                <ProfileSectionEdit kind="skillFact" label="Add skill fact" />
                <ProfileSectionEdit kind="service" label="Add service" />
              </>
            }
          />
          {portfolio.length === 0 && facts.length === 0 && evidence.length === 0 ? (
            <EmptyState
              title="Claimed evidence"
              body="Work photos and skill facts you add here are claimed until a supervisor or operator confirms them. They never appear as verified on their own."
            />
          ) : (
            <div className="space-y-6">
              {portfolio.length > 0 ? (
                <div>
                  <h3 className="type-micro mb-2">Work photos</h3>
                  <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {portfolio.map((item) => {
                      const verified = item.supervisor_verified || item.brand_verified;
                      return (
                        <li key={item.id} className="surface-card overflow-hidden">
                          <PhotoFrame src={item.image_url} alt={item.caption ?? "Work photo"} className="aspect-[4/3] w-full" />
                          <div className="flex items-start justify-between gap-2 p-3.5">
                            <div className="min-w-0">
                              <p className="break-words text-sm font-semibold">{item.caption ?? item.work_category ?? "Work photo"}</p>
                              {item.location ? <p className="text-xs text-muted-foreground">{item.location}</p> : null}
                              <div className="mt-2">
                                <TrustLabel verified={verified}>{verified ? "Verified" : "Claimed"}</TrustLabel>
                              </div>
                            </div>
                            {!verified ? <OwnerDeleteButton onDelete={() => removePortfolioItem({ id: item.id })} /> : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
              {facts.length > 0 ? (
                <div>
                  <h3 className="type-micro mb-2">Skill facts</h3>
                  <ul className="space-y-2">
                    {facts.map((fact) => (
                      <li key={fact.id} className={ROW}>
                        <div className="min-w-0">
                          <p className="type-card break-words">{fact.skill_name}</p>
                          {fact.proficiency || fact.years_experience ? (
                            <p className="mt-0.5 text-text-secondary">
                              {[fact.proficiency, fact.years_experience ? `${fact.years_experience} yrs` : null]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          ) : null}
                          <div className="mt-2">
                            <TrustLabel verified={fact.verified_projects > 0}>
                              {fact.verified_projects > 0 ? `${fact.verified_projects} verified projects` : "Claimed skill fact"}
                            </TrustLabel>
                          </div>
                        </div>
                        {fact.verified_projects === 0 ? (
                          <OwnerDeleteButton onDelete={() => removeSkillFact({ id: fact.id })} />
                        ) : null}
                      </li>
                    ))}
                  </ul>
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
                        <li key={item.id} className="surface-card overflow-hidden text-sm">
                          {src ? (
                            <PhotoFrame src={src} alt={item.note ?? "Evidence"} className="aspect-[16/9] w-full" fallback={false} />
                          ) : null}
                          <div className="flex items-start justify-between gap-3 p-4 sm:p-5">
                            <div className="min-w-0">
                              <p className="type-card break-words">{item.note ?? item.claimKind}</p>
                              <div className="mt-2">
                                <TrustLabel verified={item.verificationState === "verified"}>{trust.label}</TrustLabel>
                              </div>
                              <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{trust.detail}</p>
                            </div>
                            {item.verificationState !== "verified" ? (
                              <OwnerDeleteButton onDelete={() => removeEvidenceItem({ id: item.id })} />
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
