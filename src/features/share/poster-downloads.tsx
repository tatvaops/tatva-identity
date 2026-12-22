"use client";

import { ImageDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";
import { posterPath, type PosterKind } from "@/lib/poster/poster-text";
import { cn } from "@/lib/utils";

/**
 * Poster downloads for a share sheet: a 1080x1920 WhatsApp Status poster and a
 * square post, both with a QR code back to the page (src/app/poster). Hidden
 * while the posting-share-posters switch is off. Links are built only with
 * posterPath, the canonical poster address.
 */
export function PosterDownloads({
  kind,
  posterKey,
  heading = "Poster for WhatsApp Status",
  className,
}: Readonly<{ kind: PosterKind; posterKey: string; heading?: string; className?: string }>) {
  const enabled = useFeature(SURFACE_FLAGS.sharePosters);
  if (!enabled || !posterKey) return null;
  return (
    <div className={cn("space-y-2", className)}>
      <p className="text-xs font-semibold text-ink">{heading}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button asChild variant="outline" className="h-11 gap-1.5 sm:h-10">
          <a href={posterPath(kind, posterKey, { download: true })} download>
            <ImageDown aria-hidden />
            Status poster
          </a>
        </Button>
        <Button asChild variant="outline" className="h-11 gap-1.5 sm:h-10">
          <a href={posterPath(kind, posterKey, { format: "square", download: true })} download>
            <ImageDown aria-hidden />
            Square post
          </a>
        </Button>
      </div>
    </div>
  );
}
