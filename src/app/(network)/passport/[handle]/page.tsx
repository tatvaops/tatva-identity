import { findRenamedProfile } from "@/lib/data/network";
import { notFound, redirect, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { PublicPassportView } from "@/features/passport/public-passport";
import { QueryNotice } from "@/components/states/empty-state";
import { isPassportWorkspaceSection } from "@/lib/domain/passport-workspace";
import {
  getProfileByHandle,
  listExperiences,
  listOptedInProjects,
  listPersonPortfolio,
  listPersonSupervisorReviews,
  listProfileSkills,
  listPublicCertifications,
  listRecommendations,
  getConnectionState,
} from "@/lib/data/network";
import { nameRecommendationAuthors } from "@/lib/data/profile";
import { listEducation } from "@/lib/data/workspace";
import { getIdentitiBrandById } from "@/lib/data/identiti";
import { brandPublicHref, isGigOccupation } from "@/lib/domain/identiti-routes";
import { isFeatureEnabled } from "@/lib/features/flags";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";
import { gateResultPath, isGateHandle } from "@/lib/verify-gate/scan";
import { missingRecordMetadata } from "@/lib/domain/seo";
import { personMetadata } from "@/lib/seo/metadata";
import { getAuthContext } from "@/lib/data/query";
import { viewerIsRecruiter } from "@/lib/data/privacy";
import { applyProfilePrivacy, showAvailability, showExperience, showProjects, viewerFromNetwork } from "@/lib/domain/visibility";
import { listPublicConfirmations, NO_CONFIRMATIONS } from "@/lib/data/work-confirmations";

type PageProps = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { handle } = await params;
  const profile = await getProfileByHandle(handle);
  // A failed read is not a page to index.
  if (profile.meta.error || !profile.data) return missingRecordMetadata("Passport");
  return personMetadata(profile.data, {
    title: `${profile.data.fullName} · Passport`,
    path: `/passport/${encodeURIComponent(profile.data.handle)}`,
  });
}

export default async function PublicPassportPage({ params }: PageProps) {
  const { handle } = await params;
  const profile = await getProfileByHandle(handle);
  if (profile.meta.error) return <QueryNotice configured={profile.meta.configured} error={profile.meta.error} variant="page" />;
  if (!profile.data) {
    if (isPassportWorkspaceSection(handle)) redirect(`/passport?section=${handle}`);
    if (!profile.meta.configured) return <QueryNotice configured={false} error={null} variant="page" />;
    const moved = await findRenamedProfile(handle);
    if (moved) permanentRedirect(`/passport/${encodeURIComponent(moved.handle)}`);
    notFound();
  }

  // The writers are read as soon as the endorsements are known, beside everything below.
  const recommendationsRead = listRecommendations(profile.data.id);
  const authorsRead = nameRecommendationAuthors(recommendationsRead);
  // A gig worker's passport summary also counts work photos and supervisor reviews, as their
  // profile page does, so the two summaries agree. This page lists neither.
  const gig = isGigOccupation(profile.data.occupationMode);
  const [experiences, skills, certs, projects, recs, education, gateCheckOn, confirmations, portfolio, reviews] = await Promise.all([
    listExperiences(profile.data.id),
    listProfileSkills(profile.data.id),
    listPublicCertifications(profile.data.id),
    listOptedInProjects(profile.data.id),
    recommendationsRead,
    listEducation(profile.data.id),
    isFeatureEnabled(SURFACE_FLAGS.gateCheck),
    // Empty until work confirmations are switched on and migrated; never fails the page.
    listPublicConfirmations(profile.data).catch(() => NO_CONFIRMATIONS),
    gig ? listPersonPortfolio(profile.data.id) : null,
    gig ? listPersonSupervisorReviews(profile.data.id) : null,
  ]);
  const session = await getAuthContext();
  const connectionState = session.userId ? await getConnectionState(session.userId, profile.data.id) : "connect";
  const isOwner = session.userId === profile.data.id;
  const isRecruiter = session.userId ? await viewerIsRecruiter() : false;
  const relation = viewerFromNetwork({ isOwner, connectionState, isRecruiter });
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "localhost:3000";
  const proto = headerList.get("x-forwarded-proto") ?? "https";
  const origin = `${proto}://${host}`;

  // Employment is read from one place for this viewer: the roles they may see,
  // plus the current organisation, which is only named when roles are visible.
  const experienceVisible = showExperience(profile.data, relation);
  const projectsVisible = showProjects(profile.data, relation);
  const employerBrand =
    experienceVisible && profile.data.currentOrganisationId
      ? await getIdentitiBrandById(profile.data.currentOrganisationId).catch(() => null)
      : null;
  const employer = employerBrand
    ? {
        id: employerBrand.id,
        name: employerBrand.name,
        href: brandPublicHref(employerBrand.passportKind, employerBrand.slug),
      }
    : null;
  const nameAuthors = await authorsRead;
  const gateCheckHref = gateCheckOn && isGateHandle(profile.data.handle) ? gateResultPath(profile.data.handle) : null;

  return (
    <PublicPassportView
      profile={applyProfilePrivacy(profile.data, relation)}
      experiences={experienceVisible ? experiences.data : []}
      skills={skills.data}
      certifications={certs.data}
      projects={projectsVisible ? projects.data : []}
      recommendations={nameAuthors(recs.data)}
      education={education.data}
      origin={origin}
      showAvailability={showAvailability(profile.data, relation)}
      isOwner={isOwner}
      employer={employer}
      // A failed read is reported as unavailable, never as an empty section.
      // Reads the viewer may not see anyway stay silent.
      // Withheld lists arrive empty: the view then leaves out the share of sections present.
      withheld={{ experiences: !experienceVisible, projects: !projectsVisible }}
      failed={{
        experiences: experienceVisible && Boolean(experiences.meta.error),
        skills: Boolean(skills.meta.error),
        credentials: Boolean(certs.meta.error),
        projects: projectsVisible && Boolean(projects.meta.error),
        references: Boolean(recs.meta.error),
        education: Boolean(education.meta.error),
        photos: Boolean(portfolio?.meta.error),
        reviews: Boolean(reviews?.meta.error),
      }}
      gateCheckHref={gateCheckHref}
      roleConfirmations={experienceVisible ? confirmations.roles : undefined}
      photos={portfolio?.data}
      reviewCount={reviews?.data.length}
      photoConfirmations={portfolio ? confirmations.photos : undefined}
    />
  );
}
