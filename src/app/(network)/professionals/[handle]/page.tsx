import { findRenamedProfile } from "@/lib/data/network";
import { JsonLd, personJsonLd } from "@/lib/seo/json-ld";
import { notFound, redirect, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { ProfessionalView } from "@/features/identiti/professional-view";
import { QueryNotice } from "@/components/states/empty-state";
import { getProfileByHandle, nameRecommendationAuthors } from "@/lib/data/profile";
import { getIdentitiBrandById, listIdentitiProjectsForProfile, recordIdentitiEvent } from "@/lib/data/identiti";
import { getConnectionState, isFollowing, listExperiences, listPostsByAuthor, listProfileSkills, listPublicCertifications, listRecommendations } from "@/lib/data/network";
import { isRetryRender, loadFailed, sectionState } from "@/features/profile/section-load";
import { getAuthContext } from "@/lib/data/query";
import { viewerIsRecruiter } from "@/lib/data/privacy";
import { applyProfilePrivacy, showActivity, showExperience, showProjects, viewerFromNetwork } from "@/lib/domain/visibility";
import { isSaved, isPersonBlocked,
  isPersonMuted, listEducation, listProfileServices, recordProfileView } from "@/lib/data/workspace";
import { isGigOccupation, personPublicHref } from "@/lib/domain/identiti-routes";
import { missingRecordMetadata } from "@/lib/domain/seo";
import { personMetadata } from "@/lib/seo/metadata";
import { listPublicConfirmations, NO_CONFIRMATIONS } from "@/lib/data/work-confirmations";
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
  if (profile.meta.error || !profile.data) return missingRecordMetadata("Professional");
  return personMetadata(profile.data);
}

export default async function ProfessionalPage({ params, searchParams }: PageProps) {
  const { handle } = await params;
  const profile = await getProfileByHandle(handle);
  if (profile.meta.error) return <QueryNotice configured={profile.meta.configured} error={profile.meta.error} variant="page" />;
  if (!profile.data) {
    if (!profile.meta.configured) return <QueryNotice configured={false} error={null} variant="page" />;
    const moved = await findRenamedProfile(handle);
    if (moved) permanentRedirect(personPublicHref(moved.handle, moved.occupationMode));
    notFound();
  }
  if (isGigOccupation(profile.data.occupationMode)) {
    redirect(personPublicHref(profile.data.handle, profile.data.occupationMode));
  }
  const session = await getAuthContext();
  // A section's Retry re-renders this page for the same visit: it is not another profile view.
  const countVisit = !isRetryRender(await searchParams);
  // The writers are read as soon as the endorsements are known, beside everything below.
  const recommendationsRead = listRecommendations(profile.data.id);
  const authorsRead = nameRecommendationAuthors(recommendationsRead);
  // Work confirmations by link: empty until switched on and migrated; never fails the page.
  const confirmationsRead = listPublicConfirmations(profile.data).catch(() => NO_CONFIRMATIONS);
  const [projects, experiences, certifications, recommendations, posts, skills, services, education, connectionState, following, saved, blocked, muted, enquiryContext] =
    await Promise.all([
      listIdentitiProjectsForProfile(profile.data.id),
      listExperiences(profile.data.id),
      listPublicCertifications(profile.data.id),
      recommendationsRead,
      listPostsByAuthor(profile.data.id),
      listProfileSkills(profile.data.id),
      listProfileServices(profile.data.id),
      listEducation(profile.data.id),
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
      countVisit ? recordIdentitiEvent("professional_profile_view", "profile", profile.data.id) : undefined,
      countVisit ? recordProfileView(profile.data.id, session.userId) : undefined,
    ]);
  const isOwner = session.userId === profile.data.id;
  const isRecruiter = session.userId ? await viewerIsRecruiter() : false;
  const relation = viewerFromNetwork({ isOwner, connectionState, isRecruiter });
  // Privacy first: a section this viewer may not see is withheld, and never reports a failure.
  const experienceState = sectionState(experiences, showExperience(profile.data, relation));
  const postState = sectionState(posts, showActivity(profile.data, relation));
  const projectState = sectionState(projects, showProjects(profile.data, relation));
  // The current employer is part of the work history: it is read and shown only when
  // this viewer may see experience (the passport page applies the same rule).
  const employer =
    showExperience(profile.data, relation) && profile.data.currentOrganisationId
      ? await getIdentitiBrandById(profile.data.currentOrganisationId)
      : null;
  const nameAuthors = await authorsRead;
  const confirmations = await confirmationsRead;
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
    <ProfessionalView
      profile={applyProfilePrivacy(profile.data, relation)}
      projects={projectState === "ready" ? projects.data : []}
      employer={employer}
      experiences={experienceState === "ready" ? experiences.data : []}
      certifications={certifications.data}
      recommendations={nameAuthors(recommendations.data)}
      posts={postState === "ready" ? posts.data : []}
      // A failed read is carried to the view so it is never shown as "nothing yet".
      failed={{
        projects: projectState === "failed",
        experiences: experienceState === "failed",
        certifications: loadFailed(certifications.meta),
        recommendations: loadFailed(recommendations.meta),
        posts: postState === "failed",
        skills: loadFailed(skills.meta),
        services: loadFailed(services.meta),
        education: loadFailed(education.meta),
      }}
      skills={skills.data}
      services={services.data}
      education={education.data}
      connectionState={connectionState}
      following={following}
      signedIn={Boolean(session.userId)}
      isOwner={isOwner}
      isRecruiter={isRecruiter}
      saved={saved}
      blocked={blocked}
      muted={muted}
      roleConfirmations={experienceState === "ready" ? confirmations.roles : undefined}
      contactAction={request.contactAction}
      glanceRows={request.glanceRows}
    />
    </>
  );
}
