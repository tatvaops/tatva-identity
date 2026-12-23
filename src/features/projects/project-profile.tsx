import { DemoBadge } from "@/components/identity/demo-badge";
import Link from "next/link";
import type { ReactNode } from "react";
import { ClipboardCheck, MapPin, MessageSquareQuote } from "lucide-react";
import { CompanyCard, PersonCard } from "@/components/cards/entity-cards";
import {
  DirectoryList,
  DirectoryListItem,
  DirectoryMeta,
  DirectoryTrailing,
  DIRECTORY_ROW,
  DIRECTORY_ROW_LINKED,
  DIRECTORY_TITLE,
} from "@/components/cards/directory-list";
import { PhotoFrame } from "@/components/identity/media-photo";
import { YoutubeEmbed } from "@/components/identity/youtube-embed";
import { SaveButton } from "@/components/identity/save-button";
import { ReportEntityButton } from "@/components/identity/safety-actions";
import { VerificationBadge } from "@/components/identity/verification";
import { Badge } from "@/components/ui/badge";
import { Feature } from "@/components/feature-gate";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/states/empty-state";
import { PostCard } from "@/features/feed/feed-ui";
import { ProjectMediaLightbox } from "@/features/projects/project-media-lightbox";
import { ProjectShareActions } from "@/features/projects/project-share-actions";
import { ProjectWalkthrough } from "@/features/projects/project-walkthrough";
import { SectionUnavailable } from "@/features/company/section-unavailable";
import { EvidenceStrip, ProfileCover, ReadableText } from "@/features/identiti/identiti-chrome";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { projectStatusLabel } from "@/lib/domain/project-directory";
import { buildProjectGallery } from "@/lib/domain/project-ui-gallery";
import { publicMediaUrl } from "@/lib/media/public-url";
import { isUploadedVideoRef, youtubeEmbedUrl } from "@/lib/media/youtube";
import { isDemoRecordId } from "@/lib/domain/demo";
import { projectValueStatLabel } from "@/lib/domain/project-labels";
import { projectTypeLabel } from "@/features/projects/project-card";
import { PROJECT_FLAGS } from "@/lib/features/registry/projects";
import type { IdentitiBrand } from "@/lib/data/identiti";
import type { PostCardContexts } from "@/lib/domain/post-card-context";
import { OPERATOR_NAME } from "@/lib/trust/content";
import type { NetworkProject, Organisation, Post, ProjectMedia, PublicProfile } from "@/lib/types/identity";

/** The label of a note the Tatva team typed in, as brand pages word it. */
const RECORDED_BY_TEAM = `Recorded by ${OPERATOR_NAME}, not independently verified`;

function orgHref(org: Organisation) {
  return brandPublicHref(org.passportKind ?? "other", org.slug);
}

/** Sub-reads of the project page that can fail on their own. */
export type ProjectSectionKey = "contributors" | "companies" | "updates" | "gallery" | "products" | "milestones";
export type ProjectSectionFailures = Partial<Record<ProjectSectionKey, boolean>>;

/** A proof note. `source` says who stands behind it. */
function EvidenceNote({ label, icon, source, children }: { label: string; icon: ReactNode; source?: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-white p-4 sm:p-4" aria-label={label}>
      <p className="type-micro inline-flex items-center gap-1.5 text-brand [&_svg]:size-3.5">
        {icon}
        {label}
      </p>
      <ReadableText className="mt-2 sm:text-[15px] sm:leading-7">{children}</ReadableText>
      {source ? <p className="type-meta mt-2">{source}</p> : null}
    </section>
  );
}

export function ProjectProfileView({
  project,
  client,
  main,
  contributors,
  companies,
  updates,
  updateContexts = {},
  gallery,
  products,
  testimonialOperatorEntered = null,
  saved = false,
  signedIn = false,
  unavailable = {},
}: {
  project: NetworkProject;
  client: Organisation | null;
  main: Organisation | null;
  contributors: PublicProfile[];
  companies: Organisation[];
  updates: Post[];
  /** Who wrote each update, with its likes and comments, keyed by post id. */
  updateContexts?: PostCardContexts;
  gallery: ProjectMedia[];
  products: {
    id: string;
    application: string | null;
    location: string | null;
    product: { id: string; slug: string; name: string } | null;
    brand: IdentitiBrand | null;
  }[];
  /** network_projects.testimonial_operator_entered: true labels the client note as typed in by the Tatva team. Null when not read. */
  testimonialOperatorEntered?: boolean | null;
  saved?: boolean;
  signedIn?: boolean;
  /** Sections whose read failed. A failed read returns no rows: say so, never "none yet". */
  unavailable?: ProjectSectionFailures;
}) {
  const photos = gallery.filter((item) => Boolean(item.storagePath));
  const cover = project.coverImageUrl ?? photos[0]?.storagePath ?? null;
  const place = [project.locality, project.city].filter(Boolean).join(", ");
  const galleryItems = buildProjectGallery(cover, photos);
  // Same tests the players use, so the "Walkthrough" heading never shows above nothing.
  // Demonstration records carry no video: a seeded link is a placeholder, not footage of the project.
  const isDemo = isDemoRecordId(project.id);
  const youtubeVideo = !isDemo && Boolean(youtubeEmbedUrl(project.youtubeUrl));
  const uploadedVideo =
    !isDemo && !youtubeVideo && Boolean(isUploadedVideoRef(project.youtubeUrl) && publicMediaUrl(project.youtubeUrl));
  const hasVideo = youtubeVideo || uploadedVideo;
  const testimonialSource = testimonialOperatorEntered ? RECORDED_BY_TEAM : undefined;
  const tabs = [
    { value: "overview", label: "Overview" },
    { value: "updates", label: "Updates" },
    { value: "team", label: "Team" },
    { value: "companies", label: "Companies" },
    { value: "products", label: "Products" },
    { value: "gallery", label: "Gallery" },
    { value: "milestones", label: "Evidence" },
  ];

  return (
    <div className="content-wrap space-y-4 sm:space-y-5 sm:pb-10">
      <section
        className="overflow-hidden rounded-lg border border-border bg-white motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500"
        aria-label={`${project.name} project`}
      >
        {cover ? (
          <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-border bg-surface-muted sm:aspect-[16/9] lg:aspect-[21/9]">
            <PhotoFrame src={cover} alt={project.name} className="absolute inset-0 h-full w-full" />
          </div>
        ) : (
          <ProfileCover />
        )}
        <div className="px-3.5 pb-3.5 pt-3.5 sm:px-5 sm:pb-4 sm:pt-4 lg:px-6 lg:pb-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {project.verified && (
              <VerificationBadge
                flag={{
                  kind: "project",
                  state: "verified",
                  label: "Verified project",
                  explanation: "Scope, companies and opted-in contributors are evidenced.",
                }}
              />
            )}
            {/* Same wording and emphasis as the /projects listing card. */}
            {project.status ? (
              <Badge variant={project.status === "in_progress" ? "primary" : "muted"}>{projectStatusLabel(project.status)}</Badge>
            ) : null}
            {project.type ? <Badge variant="outline">{projectTypeLabel(project.type)}</Badge> : null}
            <DemoBadge id={project.id} />
          </div>
          <p className="type-micro mt-2.5 text-brand sm:mt-3">Project</p>
          <h1 className="type-display mt-1.5 break-words text-[1.55rem] text-foreground sm:text-[2.05rem] lg:text-[2.35rem]">{project.name}</h1>
          {place ? (
            <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              {place}
            </p>
          ) : null}
          {project.summary ? (
            <p className="mt-2.5 line-clamp-4 max-w-[68ch] text-[15px] leading-6 text-text-secondary sm:mt-3.5 sm:line-clamp-none sm:text-[17px] sm:leading-8">
              {project.summary}
            </p>
          ) : null}

          {client || main ? (
            <dl className="mt-5 grid gap-3 border-t border-border pt-4 text-sm sm:grid-cols-2">
              {/* One organisation holding both roles is named once. */}
              {client && main && client.id === main.id ? (
                <div className="min-w-0">
                  <dt className="type-micro">Client and main contractor</dt>
                  <dd className="mt-1">
                    <Link className="inline-flex min-h-11 items-center font-medium text-brand hover:underline sm:min-h-0" href={orgHref(client)}>
                      {client.name}
                    </Link>
                  </dd>
                </div>
              ) : (
                <>
                  {client ? (
                    <div className="min-w-0">
                      <dt className="type-micro">Client</dt>
                      <dd className="mt-1">
                        <Link className="inline-flex min-h-11 items-center font-medium text-brand hover:underline sm:min-h-0" href={orgHref(client)}>
                          {client.name}
                        </Link>
                      </dd>
                    </div>
                  ) : null}
                  {main ? (
                    <div className="min-w-0">
                      <dt className="type-micro">Main contractor</dt>
                      <dd className="mt-1">
                        <Link className="inline-flex min-h-11 items-center font-medium text-brand hover:underline sm:min-h-0" href={orgHref(main)}>
                          {main.name}
                        </Link>
                      </dd>
                    </div>
                  ) : null}
                </>
              )}
            </dl>
          ) : null}

          <div className="mt-5 flex flex-wrap items-center gap-2 empty:hidden [&_button]:h-11 sm:[&_button]:h-9">
            {signedIn ? <SaveButton kind="project" id={project.id} saved={saved} /> : null}
            <Feature flag={PROJECT_FLAGS.shareLink}>
              <ProjectShareActions name={project.name} path={`/projects/${project.slug}`} />
            </Feature>
            {signedIn ? <ReportEntityButton entityKind="project" entityId={project.id} /> : null}
          </div>
        </div>
        <EvidenceStrip
          label="Project record"
          items={[
            { label: projectValueStatLabel(project.valueLabel), value: project.valueLabel },
            { label: "Duration", value: project.durationLabel },
            // A count from a failed read is not a count: the figure is left out.
            { label: "People on record", value: !unavailable.contributors && contributors.length ? String(contributors.length) : null },
            { label: "Companies", value: !unavailable.companies && companies.length ? String(companies.length) : null },
            { label: "Photos", value: !unavailable.gallery && galleryItems.length ? String(galleryItems.length) : null },
          ]}
        />
      </section>

      <Tabs defaultValue="overview">
        <TabsList className="sticky top-14 z-20 -mx-3 bg-background px-3 md:mx-0 md:px-0">
          {tabs.map((item) => (
            <TabsTrigger key={item.value} value={item.value} className="min-h-11 px-3.5">
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview" className="space-y-4">
          {project.summary ? (
            <section className="rounded-lg border border-border bg-white p-4 sm:p-4" aria-labelledby="project-summary-heading">
              <h2 id="project-summary-heading" className="type-section sm:text-xl">
                Project summary
              </h2>
              <ReadableText className="mt-3">{project.summary}</ReadableText>
            </section>
          ) : (
            <EmptyState
              title="No overview yet"
              body="Companies on this project write the summary. Scope, photos, and contributors below stay as recorded."
            />
          )}
          {project.qcNotes ? (
            <EvidenceNote label="QC notes" icon={<ClipboardCheck aria-hidden />}>
              {project.qcNotes}
            </EvidenceNote>
          ) : null}
          {project.testimonial ? (
            <EvidenceNote label="Client note" icon={<MessageSquareQuote aria-hidden />} source={testimonialSource}>
              {project.testimonial}
            </EvidenceNote>
          ) : null}
          {hasVideo ? (
            // Below the project facts, never above them. A YouTube video loads only when
            // the visitor asks for it, so an unavailable one cannot paint a dead frame.
            <section className="rounded-lg border border-border bg-white p-4 sm:p-4" aria-labelledby="project-walkthrough-heading">
              <p className="type-micro text-brand">Video</p>
              <h2 id="project-walkthrough-heading" className="type-section mt-1 sm:text-xl">
                Walkthrough
              </h2>
              <div className="mt-3 max-w-3xl">
                {youtubeVideo ? (
                  <ProjectWalkthrough url={project.youtubeUrl} title={`${project.name} walkthrough`} />
                ) : (
                  <YoutubeEmbed url={project.youtubeUrl} title={`${project.name} walkthrough`} />
                )}
              </div>
            </section>
          ) : null}
        </TabsContent>
        <TabsContent value="updates" className="space-y-3">
          {unavailable.updates ? (
            <SectionUnavailable what="updates" />
          ) : updates.length === 0 ? (
            <EmptyState title="No updates yet" body="Posts that tag this project appear here, newest first." />
          ) : (
            updates.map((p) => <PostCard key={p.id} post={p} {...updateContexts[p.id]} />)
          )}
        </TabsContent>
        <TabsContent value="team">
          {unavailable.contributors ? (
            <SectionUnavailable what="contributors" />
          ) : contributors.length === 0 ? (
            <EmptyState
              title="No public contributors yet"
              body="People who worked on this project appear here once they add it to their passport and opt in to being shown."
            />
          ) : (
            <DirectoryList>
              {contributors.map((p) => (
                <DirectoryListItem key={p.id}>
                  <PersonCard profile={p} />
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
        </TabsContent>
        <TabsContent value="companies">
          {unavailable.companies ? (
            <SectionUnavailable what="companies" />
          ) : companies.length === 0 ? (
            <EmptyState title="No companies linked yet" body="Clients, contractors and vendors linked to this project will list here." />
          ) : (
            <DirectoryList>
              {companies.map((o) => (
                <DirectoryListItem key={o.id}>
                  <CompanyCard org={o} />
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
        </TabsContent>
        <TabsContent value="products">
          {unavailable.products ? (
            <SectionUnavailable what="products" />
          ) : products.length === 0 ? (
            <EmptyState
              title="No products recorded"
              body="When a product brand's material is tagged on this project, it appears here with where it was used."
            />
          ) : (
            <DirectoryList>
              {products.map((row) => {
                const href =
                  row.brand && row.product
                    ? `/product-brands/${row.brand.slug}/products/${row.product.slug}`
                    : row.brand
                      ? brandPublicHref(row.brand.passportKind, row.brand.slug)
                      : null;
                const body = (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className={DIRECTORY_TITLE}>{row.product?.name ?? "Product"}</p>
                      <DirectoryMeta items={[row.brand?.name, row.application, row.location]} />
                    </div>
                    {href ? <DirectoryTrailing /> : null}
                  </>
                );
                return (
                  <DirectoryListItem key={row.id}>
                    {href ? (
                      <Link href={href} className={DIRECTORY_ROW_LINKED}>
                        {body}
                      </Link>
                    ) : (
                      <div className={DIRECTORY_ROW}>{body}</div>
                    )}
                  </DirectoryListItem>
                );
              })}
            </DirectoryList>
          )}
        </TabsContent>
        <TabsContent value="gallery" className="space-y-3">
          {/* The cover is read with the project, so it still shows when the photo read failed. */}
          {unavailable.gallery ? <SectionUnavailable what="project photos" /> : null}
          {galleryItems.length > 0 ? (
            <ProjectMediaLightbox items={galleryItems} projectName={project.name} />
          ) : unavailable.gallery ? null : (
            <EmptyState title="No gallery yet" body="Project photos appear here when contributors opt them in. Sensitive site data stays private." />
          )}
        </TabsContent>
        <TabsContent value="milestones">
          {project.qcNotes || project.testimonial ? (
            <div className="space-y-4">
              {project.qcNotes ? (
                <EvidenceNote label="QC notes" icon={<ClipboardCheck aria-hidden />}>
                  {project.qcNotes}
                </EvidenceNote>
              ) : null}
              {project.testimonial ? (
                <EvidenceNote label="Client note" icon={<MessageSquareQuote aria-hidden />} source={testimonialSource}>
                  {project.testimonial}
                </EvidenceNote>
              ) : null}
            </div>
          ) : (
            <EmptyState title="No evidence notes yet" body="Verified QC notes and client comments appear here when recorded." />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
