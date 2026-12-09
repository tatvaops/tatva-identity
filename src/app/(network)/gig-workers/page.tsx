import { GigWorkerDirectory } from "@/features/identiti/people-directory";
import { listPortfoliosForProfiles } from "@/lib/data/identiti";
import { listPeopleDirectory } from "@/lib/data/network";
import { parsePageParam } from "@/lib/data/query";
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
  // The occupation filter runs in the query: every gig worker is reachable by paging.
  const people = await listPeopleDirectory(
    "gig_workers",
    { query: filters.q, city: filters.city, availability: filters.availability, skill: filters.skill },
    { page, pageSize: PAGE_SIZE },
  );
  const grouped = await listPortfoliosForProfiles(people.data.map((person) => person.id));
  const portfolios: Record<string, { image_url: string; caption: string | null }[]> = {};
  for (const [id, items] of Object.entries(grouped)) {
    portfolios[id] = items.slice(0, 3).map((item) => ({ image_url: item.image_url, caption: item.caption }));
  }
  return (
    <>
      <QueryNotice configured={people.meta.configured} error={people.meta.error} />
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
    </>
  );
}
