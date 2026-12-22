import type { Metadata } from "next";
import { firstParam } from "@/lib/data/list-guards";
import { parsePageParam } from "@/lib/data/query";
import { GigsView } from "@/features/jobs/jobs-gigs";
import { GigsForYou } from "@/features/jobs/for-you/openings-for-you";
import { jobFeedAlternates } from "@/lib/feeds/alternates";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Gigs",
    description: "Short site gigs for skilled trades, with seats, dates and the organisation behind each one.",
    alternates: { types: await jobFeedAlternates() },
  };
}

export default async function GigsPage({
  searchParams,
}: {
  searchParams: Promise<Partial<Record<"city" | "trade" | "q" | "page", string | string[]>>>;
}) {
  // A repeated parameter (?q=a&q=b) arrives as a list: the first value wins.
  const { city, trade, q, page } = await searchParams;
  const filters = { city: firstParam(city), trade: firstParam(trade), query: firstParam(q) };
  const pageNumber = parsePageParam(page);
  // "For you" leads the board's first, unfiltered page only; a search is answered by the board.
  const landing = pageNumber === 1 && !filters.city && !filters.trade && !filters.query;
  return (
    <GigsView
      city={filters.city}
      trade={filters.trade}
      query={filters.query}
      page={pageNumber}
      lead={landing ? <GigsForYou /> : null}
    />
  );
}
