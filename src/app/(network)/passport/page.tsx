import { redirect } from "next/navigation";
import { PassportView } from "@/features/passport/passport-view";
import { TatvaOpsProjectsPanel } from "@/features/passport/tatva-ops-projects";
import { TatvaOpsNearbyVendors, TatvaOpsVendorPanel } from "@/features/passport/tatva-ops-vendor";
import { getAuthContext } from "@/lib/data/query";
import { listPortfolio, listSkillFacts } from "@/lib/data/identiti";
import { listEducation, listEvidence, listIncomingRecommendationRequests, listProfileServices } from "@/lib/data/workspace";
import { RecommendationRequestsInbox } from "@/features/passport/recommendation-requests";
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
  searchParams: Promise<{ section?: string }>;
}) {
  const { section } = await searchParams;
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/passport");
  if (!session.profile) redirect("/onboarding");
  const [experiences, skills, certs, projects, recs, education, portfolio, facts, services, evidence, requests, tatvaProjects, tatvaVendor, nearbyVendors] =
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
    ]);
  return (
    <div className="space-y-4 sm:space-y-5">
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
      />
    </div>
  );
}
