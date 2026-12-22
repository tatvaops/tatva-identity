import type { Metadata } from "next";
import { SearchView, type SearchEntity } from "@/features/search/search-view";
import { UtilityHead } from "@/features/search/utility-kit";
import { firstParam } from "@/lib/data/list-guards";

type SearchParams = Promise<{ q?: string | string[]; type?: string | string[] }>;

/** "Search", or the words searched for: the root title template adds the product name. */
export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const query = firstParam((await searchParams).q, 60);
  return { title: query ? `\u201c${query}\u201d \u00b7 Search` : "Search" };
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  // A repeated parameter (?q=a&q=b) arrives as an array: the first value is used.
  const q = firstParam(params.q, 200);
  const type = firstParam(params.type);
  const allowed: SearchEntity[] = [
    "all",
    "people",
    "organisations",
    "projects",
    "jobs",
    "gigs",
    "skills",
    "services",
    "posts",
  ];
  const entity = allowed.includes(type as SearchEntity) ? (type as SearchEntity) : "all";
  return (
    <div className="min-w-0">
      <UtilityHead
        eyebrow="Search"
        title="Search the network"
        body="One search across public people, organisations, projects, jobs, gigs, skills, services and posts."
      />
      <SearchView initialQuery={q ?? ""} entity={entity} />
    </div>
  );
}
