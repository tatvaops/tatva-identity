import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { ProjectProfileView } from "@/features/projects/project-profile";
import { ProjectProfileScroll } from "@/features/projects/project-profile-scroll";
import { PROJECT_PENDING_MENTIONS_KEY, PROJECT_SINGLE_SCROLL_KEY } from "@/features/projects/project-flags";
import { RecordProjectView } from "@/features/projects/record-project-view";
import { getProjectBySlug, getProjectTestimonialOperatorEntered } from "@/lib/data/network";
import { getSiteJournalBySlug } from "@/lib/data/site-journals";
import { listProductUsesForProject } from "@/lib/data/identiti";
import { isSaved, listProjectCompanies, listProjectMedia, listProjectMilestones, listProjectPeople } from "@/lib/data/workspace";
import { listFeedPosts } from "@/lib/data/discovery";
import { loadPostCardContexts } from "@/lib/data/post-cards";
import { getAuthContext } from "@/lib/data/query";
import { listPendingProjectMentions } from "@/lib/data/project-mentions";
import { isFeatureEnabled } from "@/lib/features/flags";
import { ProjectMentionCard } from "@/features/projects/project-mentions";
import { QueryNotice } from "@/components/states/empty-state";
import { missingRecordMetadata } from "@/lib/domain/seo";
import { projectMetadata } from "@/lib/seo/metadata";
import { readProjectCreditFacts } from "./project-credits";

type PageProps = { params: Promise<{ id: string }> };

/** A list read that did not complete: an error, or no data source to read from. */
function readFailed(meta: { configured: boolean; error: string | null }): boolean {
  return Boolean(meta.error) || !meta.configured;
}

/** Posts that tag the project, with their authors, likes and comments. */
async function readUpdates(projectId: string, viewerId: string | null) {
  const posts = await listFeedPosts({ projectId, viewerId });
  return { posts, contexts: await loadPostCardContexts(posts.data, viewerId) };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const project = await getProjectBySlug(id);
  // A failed read is not a page to index.
  if (project.data && !project.meta.error) return projectMetadata(project.data);
  return missingRecordMetadata("Project");
}

export default async function ProjectPage({ params }: PageProps) {
  const { id } = await params;
  const project = await getProjectBySlug(id);
  if (project.meta.error) return <QueryNotice configured={project.meta.configured} error={project.meta.error} variant="page" />;
  if (project.data) {
    const current = project.data;
    const [session, singleScroll, mentionsOn] = await Promise.all([
      getAuthContext(),
      isFeatureEnabled(PROJECT_SINGLE_SCROLL_KEY),
      isFeatureEnabled(PROJECT_PENDING_MENTIONS_KEY),
    ]);
    const [contributors, companies, updates, gallery, products, saved, mentions, milestones, credits, testimonialOperatorEntered] = await Promise.all([
      listProjectPeople(current.id),
      listProjectCompanies(current),
      readUpdates(current.id, session.userId),
      listProjectMedia(current.id),
      listProductUsesForProject(current.id),
      session.userId ? isSaved(session.userId, "project", current.id) : Promise.resolve(false),
      // Feature: projects-pending-mentions. Off: the member's answer card is neither read nor shown.
      session.userId && mentionsOn ? listPendingProjectMentions(session.userId) : Promise.resolve([]),
      // Only the single-scroll page shows milestones and the role of each organisation and person.
      singleScroll ? listProjectMilestones(current.id) : Promise.resolve(null),
      singleScroll ? readProjectCreditFacts(current.id) : Promise.resolve(null),
      // Whether the Tatva team typed the client note in; only read when there is a note.
      current.testimonial ? getProjectTestimonialOperatorEntered(current.id) : Promise.resolve(null),
    ]);
    const mention = mentions.find((row) => row.project.id === current.id) ?? null;
    // A failed sub-read comes back as an empty list. Carry which ones failed so the
    // view says the section could not be loaded instead of claiming it is empty.
    const unavailable = {
      contributors: readFailed(contributors.meta),
      companies: readFailed(companies.meta),
      updates: readFailed(updates.posts.meta),
      gallery: readFailed(gallery.meta),
      products: readFailed(products.meta),
    };
    return (
      <>
        <RecordProjectView projectId={current.id} />
        {mention ? (
          <div className="content-wrap pb-4 sm:pb-5">
            <ProjectMentionCard mention={mention} />
          </div>
        ) : null}
        {singleScroll ? (
          <ProjectProfileScroll
            project={current}
            contributors={contributors.data}
            companies={companies.data}
            updates={updates.posts.data}
            updateContexts={updates.contexts}
            gallery={gallery.data}
            products={products.data}
            milestones={milestones?.data ?? []}
            organisationLinks={credits?.links ?? null}
            contributorFacts={credits?.contributors ?? null}
            testimonialOperatorEntered={testimonialOperatorEntered}
            saved={saved}
            signedIn={Boolean(session.userId)}
            unavailable={{ ...unavailable, milestones: milestones ? readFailed(milestones.meta) : false }}
          />
        ) : (
          <ProjectProfileView
            project={current}
            client={companies.data.find((org) => org.id === current.clientOrganisationId) ?? null}
            main={companies.data.find((org) => org.id === current.mainContractorId) ?? null}
            contributors={contributors.data}
            companies={companies.data}
            updates={updates.posts.data}
            updateContexts={updates.contexts}
            gallery={gallery.data}
            products={products.data}
            testimonialOperatorEntered={testimonialOperatorEntered}
            saved={saved}
            signedIn={Boolean(session.userId)}
            unavailable={unavailable}
          />
        )}
      </>
    );
  }
  const journal = await getSiteJournalBySlug(id, true);
  if (journal.data) redirect(`/journals/${journal.data.slug}`);
  if (!project.meta.configured) return <QueryNotice configured={false} error={null} variant="page" />;
  notFound();
}
