import { findRenamedProfile } from "@/lib/data/network";
import { JsonLd, personJsonLd } from "@/lib/seo/json-ld";
import { notFound, redirect, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { GigWorkerView } from "@/features/identiti/gig-worker-view";
import { QueryNotice } from "@/components/states/empty-state";
import { getProfileByHandle, nameRecommendationAuthors } from "@/lib/data/profile";
import { recordIdentitiEvent } from "@/lib/data/identiti";
import { getConnectionState, isFollowing, listExperiences, listOptedInProjects, listPersonPortfolio, listPersonSkillFacts, listPersonSupervisorReviews, listPostsByAuthor, listProfileSkills, listPublicCertifications, listRecommendations } from "@/lib/data/network";
import { isRetryRender, loadFailed, sectionState } from "@/features/profile/section-load";
import { getAuthContext } from "@/lib/data/query";
import { viewerIsRecruiter } from "@/lib/data/privacy";
import { applyProfilePrivacy, showActivity, showExperience, showProjects, viewerFromNetwork } from "@/lib/domain/visibility";
import { isSaved, isPersonBlocked,
  isPersonMuted, listEducation, listProfileServices, recordProfileView } from "@/lib/data/workspace";
import { isGigOccupation, personPublicHref } from "@/lib/domain/identiti-routes";
import { missingRecordMetadata } from "@/lib/domain/seo";
import { personMetadata } from "@/lib/seo/metadata";
import { listPublicConfirmations, NO_CONFIRMATIONS, workConfirmationsLive } from "@/lib/data/work-confirmations";
import { getEnquiryPageContext } from "@/lib/data/enquiries";
import { personRequestProps } from "@/features/enquiries/person-request";

type PageProps = {
  params: Promise<{ handle: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { handle } = await params;
  const profile = await getProfileByHandle(handle);
  // A failed read is not a page to index.
  if (profile.meta.error || !profile.data) return missingRecordMetadata("Gig worker");
  return personMetadata(profile.data);
}

export default async function GigWorkerPage({ params, searchParams }: PageProps) {
  const { handle } = await params;
  const profile = await getProfileByHandle(handle);
  if (profile.meta.error) return <QueryNotice configured={profile.meta.configured} error={profile.meta.error} variant="page" />;
  if (!profile.data) {
    if (!profile.meta.configured) return <QueryNotice configured={false} error={null} variant="page" />;
    const moved = await findRenamedProfile(handle);
    if (moved) permanentRedirect(personPublicHref(moved.handle, moved.occupationMode));
    notFound();
  }
  if (!isGigOccupation(profile.data.occupationMode)) {
    redirect(personPublicHref(profile.data.handle, profile.data.occupationMode));
  }
  const session = await getAuthContext();
  // A section's Retry re-renders this page for the same visit: it is not another profile view.
  const countVisit = !isRetryRender(await searchParams);
  // The writers are read as soon as the endorsements are known, beside everything below.
  const recommendationsRead = listRecommendations(profile.data.id);
  const authorsRead = nameRecommendationAuthors(recommendationsRead);
  // Work confirmations by link: hidden until switched on and migrated; never fails the page.
  const confirmationsLiveRead = workConfirmationsLive().catch(() => false);
  const confirmationsRead = listPublicConfirmations(profile.data).catch(() => NO_CONFIRMATIONS);
  const isOwner = session.userId === profile.data.id;
  const [portfolio, reviews, facts, experiences, posts, skills, services, certifications, projects, education, recommendations, connectionState, following, saved, blocked, muted, enquiryContext] = await Promise.all([
    listPersonPortfolio(profile.data.id),
    listPersonSupervisorReviews(profile.data.id),
    listPersonSkillFacts(profile.data.id),
    listExperiences(profile.data.id),
    listPostsByAuthor(profile.data.id),
    listProfileSkills(profile.data.id),
    listProfileServices(profile.data.id),
    // Not listed on this page: the passport summary counts them, read as the skill passport reads them.
    listPublicCertifications(profile.data.id),
    listOptedInProjects(profile.data.id),
    // Only the owner's progress card uses education, so visitors do not wait for it.
    isOwner ? listEducation(profile.data.id) : null,
    recommendationsRead,
    session.userId ? getConnectionState(session.userId, profile.data.id) : Promise.resolve("connect" as const),
    session.userId ? isFollowing(session.userId, { personId: profile.data.id }) : Promise.resolve(false),
    session.userId ? isSaved(session.userId, "profile", profile.data.id) : Promise.resolve(false),
    session.userId ? isPersonBlocked(session.userId, profile.data.id) : Promise.resolve(false),
    session.userId ? isPersonMuted(session.userId, profile.data.id) : Promise.resolve(false),
    // "Request a callback" (switches company-enquiries and posting-pro-callback) and the reply time.
    getEnquiryPageContext({
      target: { kind: "profile", id: profile.data.id },
      viewerId: session.userId,
      viewerCity: session.profile?.city ?? null,
    }),
    // Counted alongside the reads, so the visitor does not wait for it.
    countVisit ? recordIdentitiEvent("gig_worker_profile_view", "profile", profile.data.id) : undefined,
    countVisit ? recordProfileView(profile.data.id, session.userId) : undefined,
  ]);
  const isRecruiter = session.userId ? await viewerIsRecruiter() : false;
  const relation = viewerFromNetwork({ isOwner, connectionState, isRecruiter });
  // Privacy first: a section this viewer may not see is withheld, and never reports a failure.
  const experienceState = sectionState(experiences, showExperience(profile.data, relation));
  const postState = sectionState(posts, showActivity(profile.data, relation));
  const projectState = sectionState(projects, showProjects(profile.data, relation));
  const nameAuthors = await authorsRead;
  const [confirmationsLive, confirmations] = await Promise.all([confirmationsLiveRead, confirmationsRead]);
  const request = personRequestProps({
    context: enquiryContext,
    // What this viewer may see: hidden availability or location never decides or fills the button.
    profile: applyProfilePrivacy(profile.data, relation),
    services: services.data,
    viewerId: session.userId,
    path: personPublicHref(profile.data.handle, profile.data.occupationMode),
    isOwner,
    blocked,
  });
  return (
    <>
      <JsonLd data={personJsonLd(profile.data)} />
    <GigWorkerView
      profile={applyProfilePrivacy(profile.data, relation)}
      portfolio={portfolio.data}
      reviews={reviews.data}
      facts={facts.data}
      experiences={experienceState === "ready" ? experiences.data : []}
      posts={postState === "ready" ? posts.data : []}
      credentials={certifications.data}
      projects={projectState === "ready" ? projects.data : []}
      education={education?.data}
      // A failed read is carried to the view so it is never shown as "nothing yet".
      failed={{
        portfolio: loadFailed(portfolio.meta),
        reviews: loadFailed(reviews.meta),
        facts: loadFailed(facts.meta),
        experiences: experienceState === "failed",
        posts: postState === "failed",
        skills: loadFailed(skills.meta),
        services: loadFailed(services.meta),
        recommendations: loadFailed(recommendations.meta),
        credentials: loadFailed(certifications.meta),
        projects: projectState === "failed",
        education: education ? loadFailed(education.meta) : false,
      }}
      skills={skills.data}
      services={services.data}
      recommendations={nameAuthors(recommendations.data)}
      connectionState={connectionState}
      following={following}
      signedIn={Boolean(session.userId)}
      isOwner={isOwner}
      isRecruiter={isRecruiter}
      saved={saved}
      blocked={blocked}
      muted={muted}
      confirmations={
        confirmationsLive
          ? { roles: experienceState === "ready" ? confirmations.roles : {}, photos: confirmations.photos }
          : null
      }
      contactAction={request.contactAction}
      glanceRows={request.glanceRows}
    />
    </>
  );
}
