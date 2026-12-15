import { SearchView, type SearchEntity } from "@/features/search/search-view";
import { RecentSearches } from "@/features/search/recent-searches";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string }>;
}) {
  const { q, type } = await searchParams;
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
    <div>
      <DirectoryMasthead
        micro="Search"
        title="Search the network"
        body="People, companies, brands, projects, jobs, gigs, services and posts."
      />
      <RecentSearches query={q ?? ""} />
      <SearchView initialQuery={q ?? ""} entity={entity} />
    </div>
  );
}
