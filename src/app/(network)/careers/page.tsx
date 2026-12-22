import type { Metadata } from "next";
import { JobsView } from "@/features/jobs/jobs-gigs";
import { JobsForYou } from "@/features/jobs/for-you/openings-for-you";
import { parseEasyApply, parseEmploymentType } from "@/lib/domain/opening-filters";
import { firstParam } from "@/lib/data/list-guards";
import { parsePageParam } from "@/lib/data/query";
import { jobFeedAlternates } from "@/lib/feeds/alternates";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Careers",
    description: "Open roles across construction, interiors, manufacturing and allied organisations on Tatva IDENTITI.",
    alternates: { canonical: "/careers", types: await jobFeedAlternates() },
  };
}

export const revalidate = 60;

export default async function CareersPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Partial<Record<"city" | "type" | "q" | "easy" | "page", string | string[]>>>;
}>) {
  // A repeated parameter (?q=a&q=b) arrives as a list: the first value wins.
  const { city, type, q, easy, page } = await searchParams;
  const filters = {
    city: firstParam(city),
    employmentType: parseEmploymentType(firstParam(type)),
    query: firstParam(q),
    easyApply: parseEasyApply(firstParam(easy)),
  };
  const pageNumber = parsePageParam(page);
  // "For you" leads the board's first, unfiltered page only; a search is answered by the board.
  const landing = pageNumber === 1 && !filters.city && !filters.employmentType && !filters.query && !filters.easyApply;
  return (
    <JobsView
      city={filters.city}
      employmentType={filters.employmentType}
      query={filters.query}
      easyApply={filters.easyApply}
      page={pageNumber}
      basePath="/careers"
      lead={landing ? <JobsForYou hrefBase="/careers" /> : null}
    />
  );
}
