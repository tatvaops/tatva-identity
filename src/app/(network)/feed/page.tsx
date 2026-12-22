import type { Metadata } from "next";
import { parseFeedView } from "@/features/feed/feed-filter";
import { FeedView } from "@/features/feed/feed-view";
import { MemberTodayPanel } from "@/features/home/member-today";
import { parsePageParam } from "@/lib/data/query";

export const metadata: Metadata = { title: "Feed" };

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{ compose?: string | string[]; page?: string | string[]; view?: string | string[] }>;
}) {
  const { compose, page, view } = await searchParams;
  // parsePageParam: a positive whole number, 1 for anything else (negative, repeated, not a number).
  const currentPage = parsePageParam(page);
  const composing = compose === "1";
  // All or Following (messaging-feed-following). FeedView falls back to All for visitors and while the switch is off.
  const feedView = parseFeedView(view);
  return (
    <>
      {/* Signed-in members land here: their Today panel (profile-member-home) heads the first page.
          It renders nothing for visitors or with the switch off, and loads beside the feed. */}
      {currentPage === 1 && !composing ? <MemberTodayPanel /> : null}
      <FeedView compose={composing} page={currentPage} view={feedView} />
    </>
  );
}
