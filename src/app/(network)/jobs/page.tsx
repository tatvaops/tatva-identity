import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { firstParam } from "@/lib/data/list-guards";
import { isFeatureEnabled } from "@/lib/features/flags";
import { parsePageParam } from "@/lib/data/query";
import { JobsView } from "@/features/jobs/jobs-gigs";
import { JobsForYou } from "@/features/jobs/for-you/openings-for-you";
import { parseEasyApply, parseEmploymentType } from "@/lib/domain/opening-filters";
import { jobFeedAlternates } from "@/lib/feeds/alternates";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Jobs",
    description: "Open roles across construction, interiors and manufacturing, posted by organisations with public passports.",
    alternates: { types: await jobFeedAlternates() },
  };
}

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<Partial<Record<"city" | "type" | "q" | "easy" | "page", string | string[]>>>;
}) {
  // A repeated parameter (?q=a&q=b) arrives as a list: the first value wins.
  const { city, type, q, easy, page } = await searchParams;
  // One roles board: /jobs forwards to /careers with the same search. A temporary redirect,
  // because the switch can be turned off again and browsers keep permanent ones.
  if (await isFeatureEnabled("posting-single-board")) {
    const forward = new URLSearchParams();
    for (const [key, value] of Object.entries({ city, type, q, easy, page })) {
      const first = firstParam(value);
      if (first) forward.set(key, first);
    }
    const text = forward.toString();
    redirect(text ? `/careers?${text}` : "/careers");
  }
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
      lead={landing ? <JobsForYou /> : null}
    />
  );
}
