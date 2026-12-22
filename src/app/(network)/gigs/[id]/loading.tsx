"use client";

import { usePathname } from "next/navigation";
import { PostingFormSkeleton } from "@/features/jobs/posting-skeleton";
import { ApplicantListSkeleton, OpeningDetailSkeleton } from "@/app/(network)/jobs/[id]/opening-detail-skeleton";

/**
 * This boundary also covers the edit and applicant pages below it when one is
 * opened from elsewhere, so it draws the shape of the page that is loading.
 */
export default function Loading() {
  const pathname = usePathname() ?? "";
  if (pathname.endsWith("/applications")) return <ApplicantListSkeleton label="Loading applicants" />;
  if (pathname.endsWith("/edit")) return <PostingFormSkeleton label="Loading gig editor" />;
  return <OpeningDetailSkeleton label="Loading gig" />;
}
