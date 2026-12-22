import type { Metadata } from "next";
import { IdentitiPeopleDirectory } from "@/features/identiti/people-directory";
import { directoryOrganisations } from "@/features/identiti/people-directory-data";
import { getCachedPeopleDirectory } from "@/lib/data/network";
import { hardDirectoryError, parsePageParam } from "@/lib/data/query";
import { firstParam } from "@/lib/data/list-guards";
import { isFeatureEnabled } from "@/lib/features/flags";
import { QueryNotice } from "@/components/states/empty-state";
import { PEOPLE_PROOF_CARDS_FEATURE } from "../people/people-proof";
import { livePeopleCount, loadPeopleProof } from "../people/people-proof-data";

const PAGE_SIZE = 24;

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Professionals",
  description: "Architects, designers, engineers and delivery leads in construction, interiors and manufacturing, with labelled proof of their work.",
};

export default async function ProfessionalsPage({
  searchParams,
}: {
  searchParams: Promise<Record<"q" | "city" | "availability" | "skill" | "page", string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  // A repeated parameter (?q=a&q=b) arrives as an array: the first value is used, trimmed and capped.
  const filters = {
    q: firstParam(raw.q),
    city: firstParam(raw.city),
    availability: firstParam(raw.availability, 40),
    skill: firstParam(raw.skill),
    page: raw.page,
  };
  const page = parsePageParam(filters.page);
  const filtered = Boolean(filters.q || filters.city || filters.availability || filters.skill);
  const [people, proofCards, liveCount] = await Promise.all([
    getCachedPeopleDirectory(
      "professionals",
      { query: filters.q, city: filters.city, availability: filters.availability, skill: filters.skill },
      { page, pageSize: PAGE_SIZE },
    ),
    isFeatureEnabled(PEOPLE_PROOF_CARDS_FEATURE),
    // The masthead number counts live passports only, and only on the unfiltered list.
    filtered ? Promise.resolve(null) : livePeopleCount("professionals"),
  ]);
  const noticeError = hardDirectoryError(people.meta, people.data.length);
  // Current employers: public name only, so cards can say where someone works. With proof cards on,
  // skills, projects and credentials for this page in one grouped read (null when it fails).
  const [organisations, proof] = await Promise.all([
    directoryOrganisations(people.data),
    proofCards && !noticeError ? loadPeopleProof(people.data.map((person) => person.id)) : Promise.resolve(null),
  ]);
  return (
    <>
      <QueryNotice configured={people.meta.configured} error={noticeError} variant="page" />
      {noticeError ? null : (
        <IdentitiPeopleDirectory
          title="Professionals"
          body="Architects, designers, engineers and delivery leads in construction, interiors and manufacturing."
          people={people.data}
          organisations={organisations}
          query={filters.q}
          city={filters.city}
          availability={filters.availability}
          skill={filters.skill}
          path="/professionals"
          paging={{ page, pageSize: PAGE_SIZE, total: people.total }}
          liveCount={liveCount}
          proofCards={proofCards}
          proof={proof}
        />
      )}
    </>
  );
}
