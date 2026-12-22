import type { Metadata } from "next";
import { GigWorkerDirectory, type DirectoryWorkPhoto } from "@/features/identiti/people-directory";
import { listPortfoliosForProfiles } from "@/lib/data/identiti";
import { directoryOrganisations } from "@/features/identiti/people-directory-data";
import { getCachedPeopleDirectory } from "@/lib/data/network";
import { hardDirectoryError, parsePageParam } from "@/lib/data/query";
import { firstParam } from "@/lib/data/list-guards";
import { isFeatureEnabled } from "@/lib/features/flags";
import { QueryNotice } from "@/components/states/empty-state";
import { PEOPLE_PROOF_CARDS_FEATURE } from "../people/people-proof";
import { livePeopleCount, loadPeopleProof } from "../people/people-proof-data";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Gig workers",
  description: "Skilled trades with work photos, availability and the sites they have worked on, as each person chose to share.",
};

const PAGE_SIZE = 24;

export default async function GigWorkersPage({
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
  // Cached anon read — occupation filter in query; portfolios enrich after.
  const [people, proofCards, liveCount] = await Promise.all([
    getCachedPeopleDirectory(
      "gig_workers",
      { query: filters.q, city: filters.city, availability: filters.availability, skill: filters.skill },
      { page, pageSize: PAGE_SIZE },
    ),
    isFeatureEnabled(PEOPLE_PROOF_CARDS_FEATURE),
    // The masthead number counts live passports only, and only on the unfiltered list.
    filtered ? Promise.resolve(null) : livePeopleCount("gig_workers"),
  ]);
  const noticeError = hardDirectoryError(people.meta, people.data.length);
  const ids = people.data.map((person) => person.id);
  // Site photos are an enrichment: when the read throws, the cards still render and the directory says so.
  // With proof cards on, skills, projects and credentials come from one grouped read (null when it fails).
  const [loaded, organisations, proof] = await Promise.all([
    listPortfoliosForProfiles(ids).catch(() => null),
    directoryOrganisations(people.data),
    proofCards && !noticeError ? loadPeopleProof(ids) : Promise.resolve(null),
  ]);
  const photosUnavailable = loaded === null;
  const grouped = loaded ?? {};
  // Every photo is passed so the card can state the real count; the card shows the first three.
  // A supervisor or brand check is already false for a demonstration record (completedCheck in the loader).
  const portfolios: Record<string, DirectoryWorkPhoto[]> = {};
  for (const [id, items] of Object.entries(grouped)) {
    portfolios[id] = items.map((item) => ({
      image_url: item.image_url,
      caption: item.caption,
      checked: item.supervisor_verified || item.brand_verified,
    }));
  }
  return (
    <>
      <QueryNotice configured={people.meta.configured} error={noticeError} variant="page" />
      {noticeError ? null : (
        <GigWorkerDirectory
          people={people.data}
          portfolios={portfolios}
          photosUnavailable={photosUnavailable}
          organisations={organisations}
          query={filters.q}
          city={filters.city}
          availability={filters.availability}
          skill={filters.skill}
          path="/gig-workers"
          paging={{ page, pageSize: PAGE_SIZE, total: people.total }}
          liveCount={liveCount}
          proofCards={proofCards}
          proof={proof}
        />
      )}
    </>
  );
}
