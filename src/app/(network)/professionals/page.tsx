import { IdentitiPeopleDirectory } from "@/features/identiti/people-directory";
import { listPeopleDirectory } from "@/lib/data/network";
import { parsePageParam } from "@/lib/data/query";
import { QueryNotice } from "@/components/states/empty-state";

const PAGE_SIZE = 24;

export const revalidate = 60;

export default async function ProfessionalsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; city?: string; availability?: string; skill?: string; page?: string }>;
}) {
  const filters = await searchParams;
  const page = parsePageParam(filters.page);
  // The occupation filter runs in the query: every professional is reachable by paging.
  const people = await listPeopleDirectory(
    "professionals",
    { query: filters.q, city: filters.city, availability: filters.availability, skill: filters.skill },
    { page, pageSize: PAGE_SIZE },
  );
  return (
    <>
      <QueryNotice configured={people.meta.configured} error={people.meta.error} />
      <IdentitiPeopleDirectory
        title="Professionals"
        body="Executives, designers and delivery leads. Judge them by named projects, not a slogan."
        people={people.data}
        query={filters.q}
        city={filters.city}
        availability={filters.availability}
        skill={filters.skill}
        path="/professionals"
        paging={{ page, pageSize: PAGE_SIZE, total: people.total }}
      />
    </>
  );
}
