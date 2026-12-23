import { ProjectDirectory } from "@/features/projects/project-directory";
import { QueryNotice } from "@/components/states/empty-state";
import { countLive } from "@/lib/data/count-live";
import { getIdentitiBrand } from "@/lib/data/identiti";
import { getCachedProjects, getOrganisationsByIds } from "@/lib/data/network";
import { hardDirectoryError, listOk, parsePageParam } from "@/lib/data/query";
import { parseProjectStatus } from "@/lib/domain/project-directory";
import type { NetworkProject } from "@/lib/types/identity";
import type { Metadata } from "next";

const PAGE_SIZE = 12;

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Projects",
  description:
    "Delivered work published by organisations in construction, interiors and manufacturing, with city, type and stage.",
};

function clip(value: string | undefined) {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed) return undefined;
  return trimmed.slice(0, 80);
}

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; city?: string; type?: string; status?: string; brand?: string; page?: string }>;
}) {
  const filters = await searchParams;
  const page = parsePageParam(filters.page);
  const status = parseProjectStatus(filters.status);
  const brandSlug = clip(filters.brand);
  const brandResult = brandSlug ? await getIdentitiBrand(brandSlug) : null;
  const brandMissing = Boolean(brandSlug) && brandResult !== null && !brandResult.data && !brandResult.meta.error;
  const filtered = Boolean(clip(filters.q) || clip(filters.city) || clip(filters.type) || status);
  const [listed, liveCount] = await Promise.all([
    brandResult && !brandResult.data
      ? listOk<NetworkProject>([], 0)
      : getCachedProjects({
          page,
          pageSize: PAGE_SIZE,
          query: clip(filters.q),
          city: clip(filters.city),
          projectType: clip(filters.type),
          status,
          organisationId: brandResult?.data?.id,
        }),
    // The masthead states the directory's live size, so a filtered or brand view does not need it. Anon, like the list.
    filtered || brandSlug ? null : countLive("network_projects", {}, { anon: true }),
  ]);
  // Name and logo of the organisation on each card. Decorative: a failed lookup only drops the line.
  const organisationIds = listed.data
    .flatMap((project) => [project.mainContractorId, project.clientOrganisationId])
    .filter((id): id is string => Boolean(id));
  const organisations = Object.fromEntries(
    (await getOrganisationsByIds(organisationIds).catch(() => [])).map((org) => [org.id, { name: org.name, logoPath: org.logoPath }]),
  );
  const noticeError = brandResult?.meta.error ?? hardDirectoryError(listed.meta, listed.data.length);
  // A failed read replaces the list only: the heading and the filters stay, as on the other directories.
  return (
    <ProjectDirectory
      projects={listed.data}
      query={clip(filters.q)}
      city={clip(filters.city)}
      projectType={clip(filters.type)}
      status={status}
      brandSlug={brandResult?.data ? brandSlug : undefined}
      brandName={brandResult?.data?.name}
      brandMissing={brandMissing}
      paging={{ page, pageSize: PAGE_SIZE, total: listed.total }}
      liveCount={liveCount}
      organisations={organisations}
      unavailable={Boolean(noticeError)}
      notice={
        <QueryNotice
          configured={listed.meta.configured && (brandResult?.meta.configured ?? true)}
          error={noticeError}
          variant="inline"
        />
      }
    />
  );
}
