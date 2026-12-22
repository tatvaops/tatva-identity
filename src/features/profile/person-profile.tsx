import {
  AboutSection,
  CredentialsSection,
  ExperienceSection,
  IndependentServicesSection,
  PassportSection,
  ProfileHeader,
  ProfileMetricStrip,
  ProfilePosts,
  ProfileSidebar,
  ProjectPortfolio,
  RecommendationsSection,
  ReputationSection,
  SkillsSection,
  VerifiedExperienceSection,
} from "@/features/profile/sections";
import { ProfileActionBar } from "@/features/profile/profile-actions";
import { calculatePassportStrength } from "@/lib/domain/passport-strength";
import { profileConfigFor, hasSection } from "@/lib/domain/profile-config";
import { profileMetrics } from "@/lib/domain/profile-metrics";
import { reputationSignals } from "@/lib/domain/reputation";
import { flagsFromEvidence } from "@/lib/domain/verification";
import { getVerifiedWorkHistory } from "@/lib/integrations/vertex";
import { getOrganisationById } from "@/lib/data/organisation";
import { getAuthContext } from "@/lib/data/query";
import { getConnectionState, isFollowing } from "@/lib/data/network";
import type {
  Experience,
  NetworkProject,
  Post,
  ProfileCertification,
  ProfileSkill,
  ProfileService,
  PublicProfile,
  RecommendationRow,
} from "@/lib/types/identity";

export async function PersonProfileView({
  profile,
  experiences,
  skills,
  certifications,
  recommendations,
  projects,
  posts,
  services = [],
}: {
  profile: PublicProfile;
  experiences: Experience[];
  skills: ProfileSkill[];
  certifications: ProfileCertification[];
  recommendations: RecommendationRow[];
  projects: NetworkProject[];
  posts: Post[];
  services?: ProfileService[];
}) {
  const session = await getAuthContext();
  const org = profile.currentOrganisationId ? (await getOrganisationById(profile.currentOrganisationId)).data : null;
  const ledger = await getVerifiedWorkHistory(profile.id);
  const config = profileConfigFor(profile.occupationMode);
  const passport = calculatePassportStrength({
    identityVerified: profile.identityVerified,
    employmentVerified: profile.employmentVerified,
    skillCount: skills.length,
    publicCredentialCount: certifications.length,
    projectCount: projects.length,
    recommendationCount: recommendations.length,
    // The employer-confirmed count only counts against listed roles, so both are passed.
    experienceCount: experiences.length,
    employerConfirmedCount: experiences.filter((e) => e.source === "organisation_verified").length,
  });
  const flags = flagsFromEvidence({ profile, skills, certifications, projects });
  const metrics = profileMetrics({
    projectCount: projects.length,
    skillCount: skills.length,
    recommendationCount: recommendations.length,
    verifiedShiftTotal: ledger.reduce((sum, row) => sum + (row.verifiedShifts ?? 0), 0) || null,
    rating: null,
  });
  const connectionState =
    session.userId && session.userId !== profile.id
      ? await getConnectionState(session.userId, profile.id)
      : "connect";
  const following =
    session.userId && session.userId !== profile.id
      ? await isFollowing(session.userId, { personId: profile.id })
      : false;
  const isOwner = session.userId === profile.id;
  const signals = reputationSignals({ profile, recommendations, certifications, projects });

  return (
    <div className="content-wrap space-y-4 pb-24 sm:space-y-5 sm:pb-28 md:pb-10">
      <ProfileHeader
        profile={profile}
        org={org}
        flags={flags}
        connectionState={connectionState}
        following={following}
        hireLabel={config.hireLabel}
        isOwner={isOwner}
        signedIn={Boolean(session.userId)}
      />
      <ProfileMetricStrip metrics={metrics} />

      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          {hasSection(config, "about") && <AboutSection profile={profile} />}
          <ReputationSection signals={signals} />
          {hasSection(config, "passport") && <PassportSection strength={passport} handle={profile.handle} />}
          {hasSection(config, "services") && (
            <IndependentServicesSection services={services} canEdit={isOwner} />
          )}
          {hasSection(config, "experience") && <ExperienceSection experiences={experiences} canEdit={isOwner} />}
          {hasSection(config, "verifiedHistory") && <VerifiedExperienceSection rows={ledger} />}
          {hasSection(config, "projects") && <ProjectPortfolio projects={projects} canEdit={isOwner} />}
          {hasSection(config, "skills") && (
            <SkillsSection skills={skills} canEdit={isOwner} canEndorse={Boolean(session.userId && !isOwner)} />
          )}
          {hasSection(config, "credentials") && (
            <CredentialsSection certifications={certifications} canEdit={isOwner} />
          )}
          {hasSection(config, "recommendations") && (
            <RecommendationsSection
              recommendations={recommendations}
              toProfileId={profile.id}
              canWrite={Boolean(session.userId && !isOwner)}
              canRequest={Boolean(session.userId && !isOwner)}
            />
          )}
          {hasSection(config, "posts") && <ProfilePosts posts={posts} author={profile} />}
        </div>
        <ProfileSidebar profile={profile} org={org} canEdit={isOwner} />
      </div>

      <div className="fixed inset-x-0 bottom-[var(--shell-bottom-bar,calc(3.5rem+env(safe-area-inset-bottom)))] z-30 border-t border-border bg-white/95 px-3 py-2.5 pb-[calc(0.625rem+var(--shell-bottom-safe,0px))] backdrop-blur-md md:hidden [&_a]:h-11 [&_button]:h-11">
        <ProfileActionBar
          profile={profile}
          connectionState={connectionState}
          following={following}
          hireLabel={config.hireLabel}
          isOwner={isOwner}
          signedIn={Boolean(session.userId)}
          layout="mobile"
        />
      </div>
    </div>
  );
}
