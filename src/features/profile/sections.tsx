import type { ReactNode } from "react";
import Link from "next/link";
import { Building2, MapPin } from "lucide-react";
import { CompanyCard, PassportStrength, ProjectCard, ServiceLedger } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { AvailabilityBadge, VerificationBadge } from "@/components/identity/verification";
import { InitialsAvatar } from "@/components/identity/visuals";
import { CredentialCard } from "@/components/identity/credential-card";
import { EmptyState } from "@/components/states/empty-state";
import { PostCard } from "@/features/feed/feed-ui";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AVAILABILITY_COPY } from "@/lib/domain/availability";
import { noChecksLabel } from "@/lib/domain/demo";
import { ProfileActionBar } from "@/features/profile/profile-actions";
import { ProfileSectionEdit, EndorseSkillButton } from "@/features/profile/profile-edit";
import { RecommendForm } from "@/features/profile/recommend-form";
import { RequestRecommendationButton } from "@/features/profile/recommend-request";
import { IdentityHeader, MetaLine, ReadableText } from "@/features/identiti/identiti-chrome";
import { professionalTitleLabel } from "@/lib/domain/professional-titles";
import type { ProfileMetric } from "@/lib/domain/profile-metrics";
import { headerFlags, SKILL_LEVEL_HELP, SKILL_LEVEL_LABEL, type VerificationFlag } from "@/lib/domain/verification";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import type { PassportStrength as PassportStrengthValue } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";
import type {
  Experience,
  NetworkProject,
  Organisation,
  Post,
  ProfileCertification,
  ProfileSkill,
  PublicProfile,
  RecommendationRow,
  ProfileService,
  ServiceLedgerRow,
} from "@/lib/types/identity";

/** Consistent section shell for the profile column: white card, h2 title, optional note and action. */
function ProfileSection({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("min-w-0 rounded-lg border border-border bg-white p-3.5 sm:p-4", className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 className="type-section">{title}</h2>
          {description ? <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function ProfileHeader({
  profile,
  org,
  flags,
  connectionState,
  following,
  hireLabel,
  isOwner,
  signedIn,
}: {
  profile: PublicProfile;
  org: Organisation | null;
  flags: VerificationFlag[];
  connectionState: "connect" | "pending" | "incoming" | "connected";
  following: boolean;
  hireLabel: string;
  isOwner: boolean;
  signedIn: boolean;
}) {
  const visibleFlags = headerFlags(flags);
  const title = professionalTitleLabel(profile.professionalTitle);
  return (
    <IdentityHeader
      cover={profile.coverPath}
      demoId={profile.id}
      eyebrow={title ?? "Professional"}
      title={profile.fullName}
      avatar={
        <InitialsAvatar
          initials={initialsFromName(profile.fullName)}
          hue={hueFromId(profile.id)}
          size={88}
          src={profile.avatarPath}
          className="relative z-10 ring-4 ring-white shadow-sm"
        />
      }
      headline={profile.headline}
      meta={
        <MetaLine
          items={[
            {
              key: "place",
              icon: <MapPin />,
              content: profile.city ? [profile.locality, profile.city, profile.state].filter(Boolean).join(", ") : null,
            },
            {
              key: "org",
              icon: <Building2 />,
              content: org ? (
                <Link href={`/org/${org.slug}`} className="font-medium text-brand hover:underline">
                  {org.name}
                </Link>
              ) : null,
            },
          ]}
        />
      }
      evidence={
        <div className="flex flex-wrap items-center gap-1.5">
          <AvailabilityBadge status={profile.availabilityStatus} labeled={false} />
          {visibleFlags.length === 0 ? (
            <p className="text-sm text-muted-foreground">{noChecksLabel(profile.id, "Verification has not been completed yet.")}</p>
          ) : (
            visibleFlags.map((v) => <VerificationBadge key={v.kind} flag={v} />)
          )}
        </div>
      }
      actions={
        <div className="hidden md:block">
          <ProfileActionBar
            profile={profile}
            connectionState={connectionState}
            following={following}
            hireLabel={hireLabel}
            isOwner={isOwner}
            signedIn={signedIn}
          />
        </div>
      }
    />
  );
}

export function ProfileMetricStrip({ metrics }: { metrics: ProfileMetric[] }) {
  if (metrics.length === 0) return null;
  return (
    <dl
      aria-label="Profile evidence"
      className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-lg border border-border bg-white px-4 py-4 sm:flex sm:flex-wrap sm:gap-x-12 sm:px-5 sm:py-4"
    >
      {metrics.map((metric) => (
        <div key={metric.id} className="min-w-0">
          <dt className="type-micro">{metric.label}</dt>
          <dd className="mt-1 text-lg font-semibold tracking-tight text-foreground tabular-nums sm:text-xl">{metric.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function AboutSection({ profile }: { profile: PublicProfile }) {
  const arrangement = profile.arrangement.replaceAll("_", " ");
  const facts = [
    profile.languages.length > 0 ? { label: "Languages", value: profile.languages.join(", ") } : null,
    profile.preferredWorkLocations.length > 0 ? { label: "Preferred locations", value: profile.preferredWorkLocations.join(", ") } : null,
    { label: "Arrangement", value: arrangement, capitalize: true },
    { label: "Relocate", value: profile.willingToRelocate ? "Yes" : "No" },
    { label: "Travel", value: profile.willingToTravel ? "Yes" : "No" },
  ].filter((fact): fact is { label: string; value: string; capitalize?: boolean } => fact !== null);
  return (
    <ProfileSection title="About">
      {profile.about ? (
        <ReadableText>{profile.about}</ReadableText>
      ) : (
        <p className="text-sm text-muted-foreground">No about section yet.</p>
      )}
      <dl className="mt-5 grid gap-x-6 gap-y-3 border-t border-border pt-4 text-sm sm:grid-cols-2">
        {facts.map((fact) => (
          <div key={fact.label} className="min-w-0">
            <dt className="type-micro">{fact.label}</dt>
            <dd className={cn("mt-0.5 break-words text-foreground", fact.capitalize && "capitalize")}>{fact.value}</dd>
          </div>
        ))}
      </dl>
    </ProfileSection>
  );
}

export function ExperienceSection({
  experiences,
  canEdit,
}: {
  experiences: Experience[];
  canEdit: boolean;
}) {
  return (
    <ProfileSection
      title="Experience"
      description="Self-declared roles. Not the same as verified work history."
      action={canEdit ? <ProfileSectionEdit kind="experience" label="Add" /> : undefined}
    >
      {experiences.length === 0 ? (
        <EmptyState
          title="No experience yet"
          body="Self-declared roles appear here. Verified engagements stay in work history."
        />
      ) : (
        <ol className="relative ml-1.5 space-y-4 border-l border-border pl-5 sm:space-y-5 sm:pl-6">
          {experiences.map((exp) => (
            <li key={exp.id} className="relative min-w-0">
              <span
                className={cn(
                  "absolute -left-[26px] top-1.5 size-2.5 rounded-full ring-4 ring-white sm:-left-[30px]",
                  exp.source === "organisation_verified" ? "bg-verify" : "border-2 border-border-strong bg-white",
                )}
                aria-hidden
              />
              <p className="type-card break-words">{exp.title}</p>
              <p className="text-sm text-text-secondary">{exp.organisationNameText}</p>
              {(exp.startDate || exp.endDate || exp.locationLabel) && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {[exp.locationLabel, [exp.startDate, exp.endDate || "Present"].filter(Boolean).join(" – ")]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              <p className={cn("type-micro mt-2", exp.source === "organisation_verified" && "text-verify")}>
                {exp.source === "organisation_verified" ? "Organisation verified" : "Self declared"}
              </p>
              {exp.responsibilities.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-6 text-text-secondary">
                  {exp.responsibilities.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      )}
    </ProfileSection>
  );
}

export function VerifiedExperienceSection({ rows }: { rows: ServiceLedgerRow[] }) {
  return (
    <ProfileSection
      title="Verified work history"
      description="Derived from Tatva operational records when connected. Not an editable resume."
      className="border-l-2 border-l-verify"
    >
      {rows.length === 0 ? (
        <EmptyState
          title="No verified work history yet"
          body="Verified engagements appear when operational records are connected — not self-declared roles."
        />
      ) : (
        <>
          <ul className="space-y-3 md:hidden">
            {rows.map((row) => (
              <li key={row.id} className="rounded-lg border border-border p-3">
                <p className="type-card break-words">{row.projectName}</p>
                <p className="text-xs text-muted-foreground">
                  {row.organisationName} · {row.role}
                </p>
                <p className="mt-1 text-xs font-medium text-verify">
                  {row.verificationSource === "organisation"
                    ? "Verified by organisation"
                    : "Derived from verified project record"}
                </p>
                {row.verifiedShifts != null && (
                  <p className="mt-1 text-sm tabular-nums text-foreground">{row.verifiedShifts} verified shifts</p>
                )}
              </li>
            ))}
          </ul>
          <div className="hidden md:block">
            <ServiceLedger rows={rows} />
          </div>
        </>
      )}
    </ProfileSection>
  );
}

export function ProjectPortfolio({
  projects,
  canEdit,
}: {
  projects: NetworkProject[];
  canEdit: boolean;
}) {
  return (
    <ProfileSection title="Projects" action={canEdit ? <ProfileSectionEdit kind="project" label="Add" /> : undefined}>
      {projects.length === 0 ? (
        <EmptyState title="No verified projects yet" body="Opted-in contributions link to the project page." />
      ) : (
        <DirectoryList>
          {projects.map((p) => (
            <DirectoryListItem key={p.id}>
              <ProjectCard project={p} />
            </DirectoryListItem>
          ))}
        </DirectoryList>
      )}
    </ProfileSection>
  );
}

const SKILL_TONE: Record<string, string> = {
  tatva_verified: "border-brand/30 bg-secondary",
  employer_verified: "border-verify/30 bg-verify/5",
  certification_verified: "border-warning/30 bg-warning/5",
  community_endorsed: "border-border bg-surface-muted",
  self_declared: "border-border bg-white",
};

export function SkillsSection({
  skills,
  canEdit,
  canEndorse,
}: {
  skills: ProfileSkill[];
  canEdit: boolean;
  canEndorse?: boolean;
}) {
  return (
    <ProfileSection
      title="Skills"
      description="Verification level is shown as text, not colour alone."
      action={canEdit ? <ProfileSectionEdit kind="skill" label="Add" /> : undefined}
    >
      {skills.length === 0 ? (
        <EmptyState title="No skills yet" body="Skills you add show their verification level." />
      ) : (
        <div className="flex flex-wrap gap-2">
          {skills.map((s) => (
            <Tooltip key={s.id}>
              <TooltipTrigger asChild>
                <div className={cn("rounded-md border px-3 py-2", SKILL_TONE[s.verificationLevel] ?? SKILL_TONE.self_declared)}>
                  <p className="text-sm font-medium text-foreground">{s.skillName}</p>
                  <p className="text-[11px] text-muted-foreground">{SKILL_LEVEL_LABEL[s.verificationLevel]}</p>
                  {canEndorse ? <EndorseSkillButton profileSkillId={s.id} /> : null}
                </div>
              </TooltipTrigger>
              <TooltipContent>
                <p className="font-medium">{SKILL_LEVEL_LABEL[s.verificationLevel]}</p>
                <p className="mt-1 text-white/80">{SKILL_LEVEL_HELP[s.verificationLevel]}</p>
              </TooltipContent>
            </Tooltip>
          ))}
        </div>
      )}
    </ProfileSection>
  );
}

export function CredentialsSection({
  certifications,
  canEdit,
}: {
  certifications: ProfileCertification[];
  canEdit: boolean;
}) {
  return (
    <ProfileSection
      title="Credentials"
      description="Public wallet only. Documents stay private."
      action={canEdit ? <ProfileSectionEdit kind="certification" label="Add" /> : undefined}
    >
      {certifications.length === 0 ? (
        <EmptyState title="No public credentials yet" body="Name, issuer, and state are public. Documents stay private." />
      ) : (
        <DirectoryList>
          {certifications.map((c) => (
            <DirectoryListItem key={c.id}>
              <div className="px-3.5 py-3 sm:px-4 sm:py-3.5">
                <CredentialCard credential={c} />
              </div>
            </DirectoryListItem>
          ))}
        </DirectoryList>
      )}
    </ProfileSection>
  );
}

export function RecommendationsSection({
  recommendations,
  toProfileId,
  canWrite,
  canRequest,
}: {
  recommendations: RecommendationRow[];
  toProfileId?: string;
  canWrite?: boolean;
  canRequest?: boolean;
}) {
  return (
    <ProfileSection title="Recommendations">
      <div className="space-y-3">
        {recommendations.length === 0 && (
          <EmptyState title="No recommendations yet" body="Verified references appear here." />
        )}
        {recommendations.map((r) => (
          <figure key={r.id} className="rounded-lg border-l-2 border-l-brand bg-surface-muted px-4 py-4">
            <blockquote className="text-[15px] leading-7 text-text-secondary">“{r.body}”</blockquote>
            {r.relationship ? <figcaption className="type-micro mt-2 text-brand">{r.relationship}</figcaption> : null}
          </figure>
        ))}
        {canWrite && toProfileId ? <RecommendForm toProfileId={toProfileId} /> : null}
        {canRequest && toProfileId ? <RequestRecommendationButton toProfileId={toProfileId} /> : null}
      </div>
    </ProfileSection>
  );
}

export function ReputationSection({ signals }: { signals: { id: string; label: string; source: string }[] }) {
  if (signals.length === 0) return null;
  return (
    <ProfileSection title="Trust signals" description="Only evidence that already exists. There is no hidden score.">
      <ul className="divide-y divide-border">
        {signals.map((signal) => (
          <li key={signal.id} className="py-2.5 first:pt-0 last:pb-0">
            <p className="text-sm font-medium text-foreground">{signal.label}</p>
            <p className="text-xs text-muted-foreground">{signal.source}</p>
          </li>
        ))}
      </ul>
    </ProfileSection>
  );
}

export function IndependentServicesSection({
  services = [],
  canEdit,
}: {
  services?: ProfileService[];
  canEdit?: boolean;
}) {
  return (
    <ProfileSection title="Services" action={canEdit ? <ProfileSectionEdit kind="service" label="Add" /> : undefined}>
      {services.length === 0 ? (
        <EmptyState
          title="No services listed"
          body="Services you add here are public. This is not a quote or payment flow."
          action={
            canEdit ? (
              <Link className="text-sm font-medium text-brand hover:underline" href="/companies/new">
                Or create an organisation
              </Link>
            ) : undefined
          }
        />
      ) : (
        <DirectoryList>
          {services.map((service) => (
            <DirectoryListItem key={service.id}>
              <div className="flex min-h-[4.25rem] min-w-0 items-start gap-3 px-3.5 py-3 sm:px-4 sm:py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="type-card break-words">{service.name}</p>
                  {service.description ? (
                    <p className="mt-0.5 line-clamp-2 text-sm text-text-secondary">{service.description}</p>
                  ) : null}
                  {(service.locations.length > 0 || service.availabilityLabel) && (
                    <p className="type-meta mt-0.5 text-muted-foreground">
                      {[service.locations.join(", "), service.availabilityLabel].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>
              </div>
            </DirectoryListItem>
          ))}
        </DirectoryList>
      )}
    </ProfileSection>
  );
}

export function ProfileSidebar({
  profile,
  org,
  canEdit,
}: {
  profile: PublicProfile;
  org: Organisation | null;
  canEdit: boolean;
}) {
  const availability = AVAILABILITY_COPY[profile.availabilityStatus] ?? AVAILABILITY_COPY.not_looking;
  return (
    <aside className="hidden space-y-4 lg:sticky lg:top-20 lg:block lg:self-start">
      <section className="rounded-lg border border-border bg-white p-3.5 sm:p-4" aria-labelledby="profile-availability">
        <div className="flex items-center justify-between gap-3">
          <h2 id="profile-availability" className="type-micro">
            Availability
          </h2>
          {canEdit && <ProfileSectionEdit kind="availability" label="Edit" />}
        </div>
        <p className="type-card mt-2">{availability.label}</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{availability.hint}</p>
        {profile.preferredRoles.length > 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">{profile.preferredRoles.join(", ")}</p>
        ) : null}
        {canEdit ? (
          <Link className="mt-3 inline-block text-sm font-medium text-brand hover:underline" href="/passport/documents">
            Document vault
          </Link>
        ) : null}
      </section>
      {org && (
        <section aria-labelledby="profile-organisation">
          <h2 id="profile-organisation" className="type-micro mb-2">
            Organisation
          </h2>
          <CompanyCard org={org} />
        </section>
      )}
    </aside>
  );
}

export function PassportSection({
  strength,
  handle,
}: {
  strength: PassportStrengthValue;
  handle: string;
}) {
  return (
    <PassportStrength
      completeness={strength.completeness}
      components={strength.components}
      hrefFor={(id) => `/passport/${handle}#${id}`}
    />
  );
}

export function ProfilePosts({ posts, author }: { posts: Post[]; author: PublicProfile }) {
  return (
    <section className="space-y-3" aria-labelledby="profile-posts">
      <h2 id="profile-posts" className="type-section">
        Posts
      </h2>
      {posts.length === 0 ? (
        <EmptyState title="No posts yet" body="Updates from this professional appear here." />
      ) : (
        posts.map((p) => <PostCard key={p.id} post={p} author={author} />)
      )}
    </section>
  );
}
