import { DemoBadge } from "@/components/identity/demo-badge";
import Link from "next/link";
import type { ReactNode } from "react";
import { ClipboardCheck, MapPin, MessageSquareQuote } from "lucide-react";
import { CompanyCard, PersonCard } from "@/components/cards/entity-cards";
import { PhotoFrame } from "@/components/identity/media-photo";
import { YoutubeEmbed } from "@/components/identity/youtube-embed";
import { SaveButton } from "@/components/identity/save-button";
import { ReportEntityButton } from "@/components/identity/safety-actions";
import { VerificationBadge } from "@/components/identity/verification";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/states/empty-state";
import { PostCard } from "@/features/feed/feed-ui";
import { EvidenceStrip, ProfileCover, ReadableText } from "@/features/identiti/identiti-chrome";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import type { IdentitiBrand } from "@/lib/data/identiti";
import type { NetworkProject, Organisation, Post, ProjectMedia, PublicProfile } from "@/lib/types/identity";

function orgHref(org: Organisation) {
  return brandPublicHref(org.passportKind ?? "other", org.slug);
}

function EvidenceNote({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="surface-card p-4 sm:p-5" aria-label={label}>
      <p className="type-micro inline-flex items-center gap-1.5 text-brand [&_svg]:size-3.5">
        {icon}
        {label}
      </p>
      <ReadableText className="mt-2 sm:text-[15px] sm:leading-7">{children}</ReadableText>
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
  gallery,
  products,
  saved = false,
  signedIn = false,
}: {
  project: NetworkProject;
  client: Organisation | null;
  main: Organisation | null;
  contributors: PublicProfile[];
  companies: Organisation[];
  updates: Post[];
  gallery: ProjectMedia[];
  products: {
    id: string;
    application: string | null;
    location: string | null;
    product: { id: string; slug: string; name: string } | null;
    brand: IdentitiBrand | null;
  }[];
  saved?: boolean;
  signedIn?: boolean;
}) {
  const photos = gallery.filter((item) => Boolean(item.storagePath));
  const cover = project.coverImageUrl ?? photos[0]?.storagePath ?? null;
  const place = [project.locality, project.city].filter(Boolean).join(", ");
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
    <div className="content-wrap space-y-5 pb-14 sm:space-y-6">
      <section className="surface-card overflow-hidden" aria-label={`${project.name} project`}>
        {cover ? (
          <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-border bg-surface-muted sm:aspect-[16/9] lg:aspect-[21/9]">
            <PhotoFrame src={cover} alt={project.name} className="absolute inset-0 h-full w-full" />
          </div>
        ) : (
          <ProfileCover />
        )}
        <div className="px-4 pb-5 pt-5 sm:px-7 sm:pb-7 sm:pt-6">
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
            <Badge variant="outline" className="capitalize">{project.status.replace("_", " ")}</Badge>
            {project.type && <Badge variant="outline">{project.type}</Badge>}
            <DemoBadge id={project.id} />
          </div>
          <p className="type-micro mt-4 text-brand">Project</p>
          <h1 className="type-display mt-1.5 break-words text-[2rem] text-foreground sm:text-[2.5rem] lg:text-[2.75rem]">{project.name}</h1>
          {place ? (
            <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              {place}
            </p>
          ) : null}
          {project.summary ? (
            <p className="mt-4 line-clamp-4 max-w-[68ch] text-base leading-7 text-text-secondary sm:line-clamp-none sm:text-[17px] sm:leading-8">
              {project.summary}
            </p>
          ) : null}

          {client || main ? (
            <dl className="mt-5 grid gap-3 border-t border-border pt-4 text-sm sm:grid-cols-2">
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
            </dl>
          ) : null}

          {signedIn ? (
            <div className="mt-5 flex flex-wrap items-center gap-2 [&_button]:h-11 sm:[&_button]:h-9">
              <SaveButton kind="project" id={project.id} saved={saved} />
              <ReportEntityButton entityKind="project" entityId={project.id} />
            </div>
          ) : null}
          {project.youtubeUrl ? (
            <div className="mt-6 overflow-hidden rounded-lg">
              <YoutubeEmbed url={project.youtubeUrl} title={`${project.name} walkthrough`} />
            </div>
          ) : null}
        </div>
        <EvidenceStrip
          label="Project record"
          items={[
            { label: "Project value", value: project.valueLabel },
            { label: "Duration", value: project.durationLabel },
            { label: "People on record", value: contributors.length ? String(contributors.length) : null },
            { label: "Companies", value: companies.length ? String(companies.length) : null },
            { label: "Photos", value: photos.length ? String(photos.length) : null },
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
            <section className="surface-card p-4 sm:p-6" aria-labelledby="project-summary-heading">
              <h2 id="project-summary-heading" className="type-section sm:text-xl">
                Project summary
              </h2>
              <ReadableText className="mt-3">{project.summary}</ReadableText>
            </section>
          ) : (
            <EmptyState
              title="No overview yet"
              body="The project summary is written by the companies on this project. Scope, photos and contributors below are shown as recorded."
            />
          )}
          {project.qcNotes ? (
            <EvidenceNote label="QC notes" icon={<ClipboardCheck aria-hidden />}>
              {project.qcNotes}
            </EvidenceNote>
          ) : null}
          {project.testimonial ? (
            <EvidenceNote label="Client note" icon={<MessageSquareQuote aria-hidden />}>
              {project.testimonial}
            </EvidenceNote>
          ) : null}
        </TabsContent>
        <TabsContent value="updates" className="space-y-3">
          {updates.length === 0 ? (
            <EmptyState title="No updates yet" body="Posts that tag this project appear here, newest first." />
          ) : (
            updates.map((p) => <PostCard key={p.id} post={p} />)
          )}
        </TabsContent>
        <TabsContent value="team">
          {contributors.length === 0 ? (
            <EmptyState
              title="No public contributors yet"
              body="People who worked on this project appear here once they add it to their passport and opt in to being shown."
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {contributors.map((p) => (
                <PersonCard key={p.id} profile={p} />
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent value="companies">
          {companies.length === 0 ? (
            <EmptyState title="No companies linked yet" body="Clients, contractors and vendors linked to this project will list here." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {companies.map((o) => (
                <CompanyCard key={o.id} org={o} />
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent value="products">
          {products.length === 0 ? (
            <EmptyState
              title="No products recorded"
              body="When a product brand's material is tagged on this project, it appears here with where it was used."
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {products.map((row) => {
                const href =
                  row.brand && row.product
                    ? `/product-brands/${row.brand.slug}/products/${row.product.slug}`
                    : row.brand
                      ? brandPublicHref(row.brand.passportKind, row.brand.slug)
                      : null;
                const body = (
                  <>
                    <p className="type-card break-words group-hover:text-brand">{row.product?.name ?? "Product"}</p>
                    {row.brand?.name || row.application || row.location ? (
                      <p className="mt-1 text-sm text-muted-foreground">
                        {[row.brand?.name, row.application, row.location].filter(Boolean).join(" · ")}
                      </p>
                    ) : null}
                  </>
                );
                return href ? (
                  <Link key={row.id} href={href} className="group lift surface-card block min-w-0 p-4">
                    {body}
                  </Link>
                ) : (
                  <div key={row.id} className="surface-card min-w-0 p-4">
                    {body}
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>
        <TabsContent value="gallery">
          {photos.length === 0 && !cover ? (
            <EmptyState title="No gallery yet" body="Project photos appear here when contributors opt them in. Sensitive site data stays private." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {cover ? (
                <figure className="surface-card overflow-hidden">
                  <div className="relative aspect-[4/3]">
                    <PhotoFrame src={cover} alt="" className="absolute inset-0 h-full w-full" />
                  </div>
                </figure>
              ) : null}
              {photos
                .filter((item) => item.storagePath !== cover)
                .map((item) => (
                  <figure key={item.id} className="surface-card flex flex-col overflow-hidden">
                    <div className="relative aspect-[4/3]">
                      <PhotoFrame src={item.storagePath} alt={item.caption ?? ""} className="absolute inset-0 h-full w-full" />
                      {item.kind !== "photo" ? (
                        <span className="absolute left-2.5 top-2.5">
                          <Badge variant="muted" className="bg-white/95 capitalize shadow-sm">{item.kind}</Badge>
                        </span>
                      ) : null}
                    </div>
                    {item.caption ? <figcaption className="p-3 text-sm text-muted-foreground">{item.caption}</figcaption> : null}
                  </figure>
                ))}
            </div>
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
                <EvidenceNote label="Client note" icon={<MessageSquareQuote aria-hidden />}>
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
