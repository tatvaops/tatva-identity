import { GigWorkerDirectory } from "@/features/identiti/people-directory";
import { listPortfoliosForProfiles } from "@/lib/data/identiti";
import { getCachedPeopleDirectory } from "@/lib/data/network";
import { hardDirectoryError, parsePageParam } from "@/lib/data/query";
import { QueryNotice } from "@/components/states/empty-state";

export const revalidate = 60;

const PAGE_SIZE = 24;

export default async function GigWorkersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; city?: string; availability?: string; skill?: string; page?: string }>;
}) {
  const filters = await searchParams;
  const page = parsePageParam(filters.page);
  // Cached anon read — occupation filter in query; portfolios enrich after.
  const people = await getCachedPeopleDirectory(
    "gig_workers",
    { query: filters.q, city: filters.city, availability: filters.availability, skill: filters.skill },
    { page, pageSize: PAGE_SIZE },
  );
  const noticeError = hardDirectoryError(people.meta, people.data.length);
  const grouped =
    people.data.length > 0 ? await listPortfoliosForProfiles(people.data.map((person) => person.id)) : {};
  const portfolios: Record<string, { image_url: string; caption: string | null }[]> = {};
  for (const [id, items] of Object.entries(grouped)) {
    portfolios[id] = items.slice(0, 3).map((item) => ({ image_url: item.image_url, caption: item.caption }));
  }
  return (
    <>
      <QueryNotice configured={people.meta.configured} error={noticeError} />
      {noticeError ? null : (
        <GigWorkerDirectory
          people={people.data}
          portfolios={portfolios}
          query={filters.q}
          city={filters.city}
          availability={filters.availability}
          skill={filters.skill}
          path="/gig-workers"
          paging={{ page, pageSize: PAGE_SIZE, total: people.total }}
        />
      )}
    </>
  );
}
