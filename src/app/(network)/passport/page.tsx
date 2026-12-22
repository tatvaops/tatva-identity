import { redirect } from "next/navigation";
import { PassportView } from "@/features/passport/passport-view";
import { PassportMe } from "@/features/passport/passport-me";
import { loadPassportConfirmations, passportConfirmationSlots } from "@/features/passport/passport-confirmation-slots";
import { loadPassportMe, PASSPORT_ME_LAYOUT_KEY } from "@/features/passport/passport-me-data";
import { TatvaOpsProjectsPanel } from "@/features/passport/tatva-ops-projects";
import { firstParam } from "@/lib/data/list-guards";
import { getAuthContext } from "@/lib/data/query";
import { listPortfolio, listSkillFacts } from "@/lib/data/identiti";
import {
  listEducation,
  listEvidence,
  listIncomingRecommendationRequests,
  listOwnCheckRequests,
  listProfileServices,
} from "@/lib/data/workspace";
import { listPendingProjectMentions } from "@/lib/data/project-mentions";
import { RecommendationRequestsInbox } from "@/features/passport/recommendation-requests";
import { PendingProjectMentions } from "@/features/projects/project-mentions";
import { PROJECT_PENDING_MENTIONS_KEY } from "@/features/projects/project-flags";
import { countProfileDocuments } from "@/features/passport/vault-count";
import { PASSPORT_VERIFICATION_TRACKER_KEY } from "@/features/passport/verification-tracker";
import { resolveMeSection } from "@/lib/domain/passport-ui-helpers";
import { resolvePassportSection } from "@/lib/domain/passport-workspace";
import { isFeatureEnabled } from "@/lib/features/flags";
import {
  listExperiences,
  listProfileSkills,
  listPublicCertifications,
  listOptedInProjects,
  listRecommendations,
} from "@/lib/data/network";
import { loadLinkedTatvaProjects } from "@/lib/tatva-ops/linked-projects";

export default async function PassportPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string | string[] }>;
}) {
  const section = firstParam((await searchParams).section, 40);
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/passport");
  if (!session.profile) redirect("/onboarding");
  const profileId = session.profile.id;

  // passport-me-layout: identity first, one "Needs you" tray, a section switcher and one progress reading.
  if (await isFeatureEnabled(PASSPORT_ME_LAYOUT_KEY)) {
    const current = resolveMeSection(section);
    const [data, confirmations] = await Promise.all([
      loadPassportMe(profileId, current),
      loadPassportConfirmations(profileId, current),
    ]);
    const slots = passportConfirmationSlots(confirmations, {
      experiences: data.experiences.data,
      photos: data.portfolio.data,
    });
    return <PassportMe profile={session.profile} section={current} data={data} slots={slots} />;
  }

  // Previous layout: trays above the workspace and eleven section tabs.
  // The vault count only feeds the verification tracker, which renders in the
  // identity section when its flag is on. Skip the query everywhere else.
  const opened = resolvePassportSection(section);
  const onIdentity = opened === "identity";
  const [experiences, skills, certs, projects, recs, education, portfolio, facts, services, evidence, requests, tatvaProjects, documentCount, checkRequests, mentions, confirmations] =
    await Promise.all([
      listExperiences(session.profile.id),
      listProfileSkills(session.profile.id),
      listPublicCertifications(session.profile.id),
      listOptedInProjects(session.profile.id),
      listRecommendations(session.profile.id),
      listEducation(session.profile.id),
      listPortfolio(session.profile.id),
      listSkillFacts(session.profile.id),
      listProfileServices(session.profile.id),
      listEvidence(session.profile.id),
      listIncomingRecommendationRequests(session.profile.id),
      loadLinkedTatvaProjects(),
      onIdentity
        ? isFeatureEnabled(PASSPORT_VERIFICATION_TRACKER_KEY).then((on) => (on ? countProfileDocuments(profileId) : null))
        : null,
      onIdentity ? listOwnCheckRequests(profileId) : [],
      // The mention cards are hidden while their switch is off, so the mentions are not read either.
      isFeatureEnabled(PROJECT_PENDING_MENTIONS_KEY).then((on) => (on ? listPendingProjectMentions(profileId) : [])),
      loadPassportConfirmations(profileId, opened),
    ]);
  const slots = passportConfirmationSlots(confirmations, { experiences: experiences.data, photos: portfolio });
  return (
    <div className="space-y-4 sm:space-y-5">
      <PendingProjectMentions mentions={mentions} />
      <RecommendationRequestsInbox requests={requests.data} />
      <TatvaOpsProjectsPanel projects={tatvaProjects.projects} source={tatvaProjects.source} />
      <PassportView
      profile={session.profile}
      section={section}
      experiences={experiences.data}
      skills={skills.data}
      certifications={certs.data}
      projects={projects.data}
      recommendations={recs.data}
      education={education.data}
      portfolio={portfolio}
      facts={facts}
      services={services.data}
      evidence={evidence.data}
      documentCount={documentCount}
      checkRequests={checkRequests}
      roleFooters={slots.roleFooters}
      photoFooters={slots.photoFooters}
      referencesExtra={slots.referencesExtra}
      evidenceCopy={slots.evidenceCopy}
      />
    </div>
  );
}
