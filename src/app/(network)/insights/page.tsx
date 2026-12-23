import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/section";
import { InsightsView } from "@/features/insights/insights-view";
import { getAuthContext } from "@/lib/data/query";
import {
  countAcceptedConnections,
  countFollowers,
  countMyApplications,
  countOrganisationViewsForIds,
  countProjectViewsForProfile,
  countReceivedApplicationsForOrganisations,
  getOwnVisibilityStats,
  listEducation,
  listStaffOrganisations,
} from "@/lib/data/workspace";
import { listExperiences, listPublicCertifications, listOptedInProjects, listProfileSkills, listRecommendations } from "@/lib/data/profile";
import { CHECKED_SKILL_LEVELS, calculatePassportStrength } from "@/lib/domain/passport-strength";
import { isNamedProfile } from "@/lib/domain/unnamed-profile";

export default async function InsightsPage() {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/insights");
  if (!session.profile) redirect("/onboarding");
  const [visibility, connections, followers, sent, skills, certs, recs, projects, experiences, education, orgs, projectViews] =
    await Promise.all([
      getOwnVisibilityStats(),
      countAcceptedConnections(session.userId),
      countFollowers(session.userId),
      countMyApplications(session.userId),
      listProfileSkills(session.userId),
      listPublicCertifications(session.userId),
      listRecommendations(session.userId),
      listOptedInProjects(session.userId),
      listExperiences(session.userId),
      listEducation(session.userId),
      listStaffOrganisations(session.userId),
      countProjectViewsForProfile(session.userId),
    ]);
  const orgIds = orgs.data.map((org) => org.id);
  const [received, orgViews] = await Promise.all([
    countReceivedApplicationsForOrganisations(orgIds),
    countOrganisationViewsForIds(orgIds),
  ]);
  const passport = calculatePassportStrength({
    identityVerified: session.profile.identityVerified,
    employmentVerified: session.profile.employmentVerified,
    skillCount: skills.data.length,
    publicCredentialCount: certs.data.length,
    projectCount: projects.data.length,
    recommendationCount: recs.data.length,
    hasName: isNamedProfile(session.profile.fullName),
    hasPhoto: Boolean(session.profile.avatarPath),
    hasHeadline: Boolean(session.profile.headline),
    hasLocation: Boolean(session.profile.city),
    experienceCount: experiences.data.length,
    educationCount: education.data.length,
    employerConfirmedCount: experiences.data.filter((e) => e.source === "organisation_verified").length,
    // The checks behind the verified labels on /passport, so the breakdown's Verified count agrees with them.
    verifiedSkillCount: skills.data.filter((skill) => CHECKED_SKILL_LEVELS.has(skill.verificationLevel)).length,
    tradeVerified: session.profile.tradeVerified,
    verifiedCredentialCount: certs.data.filter((cert) => cert.verificationState === "verified").length,
    verifiedProjectCount: projects.data.filter((project) => project.verified).length,
  });
  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        title="Insights"
        body="Counts come from real events only. Nothing is estimated."
      />
      <InsightsView
        viewCount={visibility.profileViews ?? 0}
        uniqueViewers={visibility.uniqueViewers ?? 0}
        visibilityAvailable={visibility.available}
        connectionCount={connections.data ?? 0}
        followerCount={followers.data ?? 0}
        applicationCount={sent.data ?? 0}
        receivedCount={received}
        orgViewCount={orgViews}
        searchAppearanceCount={visibility.searchAppearances ?? 0}
        projectViewCount={projectViews}
        passport={passport}
        organisations={orgs.data}
      />
    </div>
  );
}
