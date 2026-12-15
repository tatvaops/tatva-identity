import { ProjectDirectory } from "@/features/projects/project-directory";
import { QueryNotice } from "@/components/states/empty-state";
import { getIdentitiBrand } from "@/lib/data/identiti";
import { getCachedProjects } from "@/lib/data/network";
import { hardDirectoryError, listOk, parsePageParam } from "@/lib/data/query";
import { parseProjectStatus } from "@/lib/domain/project-directory";
import type { NetworkProject } from "@/lib/types/identity";

const PAGE_SIZE = 12;

export const revalidate = 60;

function clip(value: string | undefined) {
  const trimmed = value?.trim();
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
  const listed =
    brandResult && !brandResult.data
      ? listOk<NetworkProject>([], 0)
      : await getCachedProjects({
          page,
          pageSize: PAGE_SIZE,
          query: clip(filters.q),
          city: clip(filters.city),
          projectType: clip(filters.type),
          status,
          organisationId: brandResult?.data?.id,
        });
  const noticeError = brandResult?.meta.error ?? hardDirectoryError(listed.meta, listed.data.length);
  return (
    <>
      <QueryNotice configured={listed.meta.configured && (brandResult?.meta.configured ?? true)} error={noticeError} />
      {noticeError ? (
        <h1 className="sr-only">Projects</h1>
      ) : (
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
        />
      )}
    </>
  );
}
