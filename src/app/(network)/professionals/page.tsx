import { IdentitiPeopleDirectory } from "@/features/identiti/people-directory";
import { getCachedPeopleDirectory } from "@/lib/data/network";
import { hardDirectoryError, parsePageParam } from "@/lib/data/query";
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
  const people = await getCachedPeopleDirectory(
    "professionals",
    { query: filters.q, city: filters.city, availability: filters.availability, skill: filters.skill },
    { page, pageSize: PAGE_SIZE },
  );
  const noticeError = hardDirectoryError(people.meta, people.data.length);
  return (
    <>
      <QueryNotice configured={people.meta.configured} error={noticeError} />
      {noticeError ? null : (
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
      )}
    </>
  );
}
