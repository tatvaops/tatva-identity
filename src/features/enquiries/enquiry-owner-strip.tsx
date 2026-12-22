import Link from "next/link";
import { ArrowRight, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SURFACE } from "@/features/search/utility-kit";
import { durationLabel, ENQUIRIES_PATH, REPLY_MIN_SAMPLE, REPLY_WINDOW_DAYS } from "@/lib/domain/enquiry";
import type { EnquiryOwnerStats } from "@/lib/data/enquiries";
import { cn } from "@/lib/utils";

/**
 * For the person this page's requests go to: how many are waiting and their
 * own median first reply, from their real requests. A failed read says so;
 * it never shows as zero. Server-safe (no hooks).
 */
export function EnquiryOwnerStrip({
  stats,
  href = ENQUIRIES_PATH,
  className,
}: Readonly<{ stats: EnquiryOwnerStats | null; href?: string; className?: string }>) {
  let headline: string;
  let detail: string | null = null;
  if (!stats) {
    headline = "Enquiries: not known right now";
    detail = "Your requests could not be read just now. They are still in Messages.";
  } else if (stats.total === 0) {
    headline = "No enquiries yet";
    detail = "Requests from this page land here and in Messages.";
  } else {
    headline = stats.newCount > 0 ? `Enquiries · ${stats.newCount.toLocaleString("en-IN")} new` : "Enquiries · none waiting";
    // No figure: too few people asked, or fewer than half of them have had a reply (ownerReplyMedian).
    detail =
      stats.medianSeconds === null
        ? `Your reply time shows once at least ${REPLY_MIN_SAMPLE} people have asked in the last ${REPLY_WINDOW_DAYS} days and you have replied to at least half of them.`
        : `Your median first reply: ${durationLabel(stats.medianSeconds)} (last ${REPLY_WINDOW_DAYS} days).`;
  }
  return (
    <section
      aria-label="Enquiries from this page"
      className={cn(SURFACE, "flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-4", className)}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-[color-mix(in_srgb,var(--brand)_7%,white)] text-brand"
        >
          <Inbox className="size-[1.125rem]" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{headline}</p>
          {detail ? <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{detail}</p> : null}
        </div>
      </div>
      <Button asChild variant="outline" size="touch" className="w-full shrink-0 sm:w-auto">
        <Link href={href}>
          Open enquiries
          <ArrowRight aria-hidden />
        </Link>
      </Button>
    </section>
  );
}
