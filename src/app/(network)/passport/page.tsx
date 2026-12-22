import { redirect } from "next/navigation";
import { PassportView } from "@/features/passport/passport-view";
import { PassportMe } from "@/features/passport/passport-me";
import { loadPassportConfirmations, passportConfirmationSlots } from "@/features/passport/passport-confirmation-slots";
import { loadPassportMe, PASSPORT_ME_LAYOUT_KEY } from "@/features/passport/passport-me-data";
import { TatvaOpsProjectsPanel } from "@/features/passport/tatva-ops-projects";
import { TatvaOpsNearbyVendors, TatvaOpsVendorPanel } from "@/features/passport/tatva-ops-vendor";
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
import { loadLinkedTatvaVendor, loadNearbyTatvaVendors } from "@/lib/tatva-ops/linked-vendor";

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
    // The TatvaOps vendor cards follow the overview only, so a section page never waits on the vendor reads.
    // A failed TatvaOps read leaves the cards out instead of failing the page.
    const overview = current === "identity";
    const [data, confirmations, tatvaVendor, nearbyVendors] = await Promise.all([
      loadPassportMe(profileId, current),
      loadPassportConfirmations(profileId, current),
      overview ? loadLinkedTatvaVendor().catch(() => null) : null,
      overview ? loadNearbyTatvaVendors().catch(() => []) : [],
    ]);
    const slots = passportConfirmationSlots(confirmations, {
      experiences: data.experiences.data,
      photos: data.portfolio.data,
    });
    const me = <PassportMe profile={session.profile} section={current} data={data} slots={slots} />;
    if (!tatvaVendor && nearbyVendors.length === 0) return me;
    return (
      <div className="space-y-4 sm:space-y-5">
        {me}
        {/* PassportMe's frame and rail column (passport-me.tsx), so the cards line up with its main column from lg. */}
        <div className="mx-auto w-full max-w-[1080px] lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8">
          <div className="min-w-0 space-y-4 sm:space-y-5 lg:col-start-2">
            <TatvaOpsVendorPanel workspace={tatvaVendor} />
            <TatvaOpsNearbyVendors vendors={nearbyVendors} />
          </div>
        </div>
      </div>
    );
  }

  // Previous layout: trays above the workspace and eleven section tabs.
  // The vault count only feeds the verification tracker, which renders in the
  // identity section when its flag is on. Skip the query everywhere else.
  const opened = resolvePassportSection(section);
  const onIdentity = opened === "identity";
  const [experiences, skills, certs, projects, recs, education, portfolio, facts, services, evidence, requests, tatvaProjects, tatvaVendor, nearbyVendors, documentCount, checkRequests, mentions, confirmations] =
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
      loadLinkedTatvaVendor(),
      loadNearbyTatvaVendors(),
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
      <TatvaOpsVendorPanel workspace={tatvaVendor} />
      <TatvaOpsProjectsPanel projects={tatvaProjects.projects} source={tatvaProjects.source} />
      <TatvaOpsNearbyVendors vendors={nearbyVendors} />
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
