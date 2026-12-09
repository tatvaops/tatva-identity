import Link from "next/link";
import { Briefcase, Languages, Lock, MapPin } from "lucide-react";
import { AvailabilityBadge, VerificationBadge } from "@/components/identity/verification";
import { InitialsAvatar } from "@/components/identity/visuals";
import { PassportQr } from "@/components/identity/passport-qr";
import { CredentialCard } from "@/components/identity/credential-card";
import { PassportStrength, ProjectCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { calculatePassportStrength } from "@/lib/domain/passport-strength";
import { CREDENTIAL_CATEGORIES } from "@/lib/domain/credentials";
import { headerFlags, flagsFromEvidence, SKILL_LEVEL_LABEL } from "@/lib/domain/verification";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { product } from "@/lib/config";
import { IdentitiSection, IdentityHeader, MetaLine, ReadableText } from "@/features/identiti/identiti-chrome";
import type {
  Experience,
  NetworkProject,
  ProfileCertification,
  ProfileEducation,
  ProfileSkill,
  PublicProfile,
  RecommendationRow,
} from "@/lib/types/identity";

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
}) {
  const url = `${origin}/passport/${profile.handle}`;
  const passport = calculatePassportStrength({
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
  const flags = headerFlags(flagsFromEvidence({ profile, skills, certifications, projects }));
  const verifiedExperience = experiences.filter((e) => e.source === "organisation_verified");
  const fullProfileHref = personPublicHref(profile.handle, profile.occupationMode);

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-8 sm:space-y-5 sm:pb-10 print:max-w-none print:space-y-4">
      <IdentityHeader
        cover={profile.coverPath}
        demoId={profile.id}
        eyebrow={`${product.name} professional passport`}
        title={profile.fullName}
        avatar={
          <InitialsAvatar
            initials={initialsFromName(profile.fullName)}
            hue={hueFromId(profile.id)}
            size={88}
            className="ring-4 ring-white shadow-sm"
            src={profile.avatarPath}
          />
        }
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
              <p className="text-xs text-muted-foreground">Verification has not been completed yet.</p>
            ) : (
              flags.map((flag) => <VerificationBadge key={flag.kind} flag={flag} />)
            )}
          </div>
        }
      >
        <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-muted-foreground">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>Limited public view. Identity documents, rates and private files are never shown here.</span>
        </p>
        <div className="mt-4 hidden print:block">
          <PassportQr url={url} />
        </div>
      </IdentityHeader>

      <div className="grid gap-4 sm:gap-5 md:grid-cols-[minmax(0,1fr)_220px]">
        <PassportStrength
          completeness={passport.completeness}
          components={passport.components}
          hrefFor={(id) => `#${id}`}
        />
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
      </div>

      <IdentitiSection boxed id="identity" eyebrow="Checks" title="Identity">
        <p className="text-sm text-foreground">
          {profile.identityVerified
            ? "Identity is verified. Document numbers stay private."
            : "Identity is not verified yet."}
        </p>
        {profile.about ? <ReadableText className="mt-3">{profile.about}</ReadableText> : null}
      </IdentitiSection>

      <IdentitiSection
        boxed
        id="employment"
        eyebrow="Career"
        title="Employment"
        description={verifiedExperience.length > 0 ? "Showing organisation-verified roles." : undefined}
      >
        {verifiedExperience.length === 0 && experiences.length === 0 ? (
          <EmptyState title="No employment on this passport" body="Organisation-verified roles appear when confirmed." />
        ) : (
          <ul className="divide-y divide-border">
            {(verifiedExperience.length > 0 ? verifiedExperience : experiences).map((exp) => (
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
              </li>
            ))}
          </ul>
        )}
      </IdentitiSection>

      <IdentitiSection boxed id="skills" eyebrow="Expertise" title="Skills">
        {skills.length === 0 ? (
          <EmptyState title="No skills on this passport" body="Public skills and verification levels appear here." />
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

      <IdentitiSection boxed id="projects" eyebrow="Work" title="Projects">
        {projects.length === 0 ? (
          <EmptyState title="No verified projects yet" body="Opted-in project work links to the project page." />
        ) : (
          <DirectoryList>
            {projects.map((project) => (
              <DirectoryListItem key={project.id}>
                <ProjectCard project={project} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        )}
      </IdentitiSection>

      <IdentitiSection boxed id="credentials" eyebrow="Evidence" title="Credentials" description="Credential files stay private. Only the public state is shown.">
        {certifications.length === 0 ? (
          <EmptyState title="No public credentials yet" body="Credential files stay private — only public state is shown." />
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

      {education.length > 0 ? (
        <IdentitiSection boxed id="education" eyebrow="Learning" title="Education and training">
          <ul className="divide-y divide-border">
            {education.map((item) => (
              <li key={item.id} className="py-3 text-sm first:pt-0 last:pb-0">
                <p className="type-card break-words">{item.institution}</p>
                <p className="text-muted-foreground">{[item.qualification, item.course, item.fieldOfStudy].filter(Boolean).join(" · ")}</p>
              </li>
            ))}
          </ul>
        </IdentitiSection>
      ) : null}

      <IdentitiSection boxed id="references" eyebrow="Peers" title="References">
        {recommendations.length === 0 ? (
          <EmptyState title="No public references yet" body="Verified references appear on this passport." />
        ) : (
          <div className="space-y-3">
            {recommendations.map((row) => (
              <figure key={row.id} className="rounded-lg border-l-2 border-l-brand bg-surface-muted px-4 py-4">
                <blockquote className="text-[15px] leading-7 text-text-secondary">“{row.body}”</blockquote>
                {row.relationship ? <figcaption className="type-micro mt-2 text-brand">{row.relationship}</figcaption> : null}
              </figure>
            ))}
          </div>
        )}
      </IdentitiSection>

      {showAvailability ? (
        <IdentitiSection boxed id="availability" eyebrow="Status" title="Availability">
          <AvailabilityBadge status={profile.availabilityStatus} />
          {profile.preferredRoles.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {profile.preferredRoles.map((role) => (
                <Badge key={role} variant="outline">
                  {role}
                </Badge>
              ))}
            </div>
          )}
        </IdentitiSection>
      ) : null}
    </div>
  );
}
