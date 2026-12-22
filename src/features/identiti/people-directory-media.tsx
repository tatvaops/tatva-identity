"use client";

import { useState } from "react";
import { MediaSurfaceFallback } from "@/components/identity/media-photo";
import { WatchedImg } from "@/components/identity/watched-img";
import { publicMediaUrl } from "@/lib/media/public-url";
import { cn } from "@/lib/utils";

/** Ask the image CDN for a card-sized rendition when the stored URL carries no sizing of its own. */
function cardSized(url: string, width: number) {
  if (!url.startsWith("https://images.unsplash.com/") || url.includes("?")) return url;
  return `${url}?auto=format&fit=crop&w=${width}&q=75`;
}

/**
 * Quiet light surface shown when a person has no cover or work photo. Carries
 * no text. It is the product's one missing-media surface (media-photo.tsx), so
 * a person card and every other card fail the same way.
 */
export function PersonMediaFallback({ className }: Readonly<{ className?: string }>) {
  return <MediaSurfaceFallback className={className} />;
}

/**
 * A real cover or work photo at a fixed aspect. Falls back to the light
 * patterned surface when the record has no media or the file fails to load.
 */
export function PersonMedia({
  src,
  alt,
  className,
  width = 800,
}: Readonly<{ src?: string | null; alt: string; className?: string; width?: number }>) {
  const url = publicMediaUrl(src);
  const [failed, setFailed] = useState(false);
  return (
    <div className={cn("relative overflow-hidden bg-[color-mix(in_srgb,var(--brand)_5%,white)]", className)}>
      {url && !failed ? (
        <WatchedImg
          src={cardSized(url, width)}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
          onBroken={() => setFailed(true)}
        />
      ) : (
        <PersonMediaFallback />
      )}
    </div>
  );
}
