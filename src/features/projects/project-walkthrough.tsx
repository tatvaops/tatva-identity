"use client";

import { useState } from "react";
import { CirclePlay } from "lucide-react";
import { youtubeEmbedUrl } from "@/lib/media/youtube";

/**
 * Click-to-load project video. Nothing is requested from YouTube until the visitor
 * asks for it, so a removed or private video never paints a black frame on the page,
 * and the embed never outweighs the project facts above it.
 */
export function ProjectWalkthrough({ url, title }: Readonly<{ url: string | null | undefined; title: string }>) {
  const [playing, setPlaying] = useState(false);
  const embed = youtubeEmbedUrl(url);
  if (!embed) return null;

  if (playing) {
    return (
      <div className="aspect-video overflow-hidden rounded-lg border border-border bg-surface-muted">
        <iframe
          src={`${embed}?autoplay=1`}
          title={title}
          className="h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setPlaying(true)}
      className="group flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg border border-border bg-surface-muted/60 p-3 text-left transition-colors duration-150 ease-out hover:border-border-strong hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:gap-3.5 sm:p-3.5"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-full border border-border bg-white text-brand">
        <CirclePlay className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-semibold text-foreground">Play {title}</span>
        <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">Loads the video from YouTube on this page.</span>
      </span>
    </button>
  );
}
