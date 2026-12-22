"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, Expand, ImageOff, Images, X } from "lucide-react";
import { MediaSurfaceFallback, PhotoFrame } from "@/components/identity/media-photo";
import { WatchedImg } from "@/components/identity/watched-img";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { Badge } from "@/components/ui/badge";
import { galleryMosaic } from "@/features/projects/project-detail-model";
import { PROJECT_FLAGS } from "@/lib/features/registry/projects";
import { wrapIndex, type GalleryItem } from "@/lib/domain/project-ui-gallery";
import { publicMediaUrl } from "@/lib/media/public-url";
import { cn } from "@/lib/utils";

const KIND_LABEL: Record<GalleryItem["kind"], string> = { photo: "Photo", before: "Before", after: "After" };

const ROUND_BUTTON =
  "grid size-11 shrink-0 place-items-center rounded-full bg-white/10 text-white transition-colors duration-[var(--duration-fast)] hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-40";

/** A photo tile that opens the viewer. The ring is inset so a tile clipped by its frame still shows focus. */
const TILE_BUTTON =
  "group relative block overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

function altFor(item: GalleryItem, projectName: string, index: number, total: number) {
  if (item.caption) return item.caption;
  return `${projectName}, ${KIND_LABEL[item.kind].toLowerCase()} ${index + 1} of ${total}`;
}

/** What a photo tile says to a screen reader: its place, before/after, caption and what follows it. */
function openLabel(item: GalleryItem, position: number, total: number, more = 0) {
  let label = `Open photo ${position + 1} of ${total}`;
  if (item.kind !== "photo") label += ` (${KIND_LABEL[item.kind].toLowerCase()})`;
  if (item.caption) label += `: ${item.caption}`;
  if (more > 0) label += `. ${more} more after it`;
  return label;
}

function KindBadge({ kind }: Readonly<{ kind: GalleryItem["kind"] }>) {
  if (kind === "photo") return null;
  return (
    <span className="absolute left-2 top-2">
      <Badge variant="muted" className="bg-white/95 shadow-sm">
        {KIND_LABEL[kind]}
      </Badge>
    </span>
  );
}

/**
 * A thumbnail that waits its turn: loaded lazily and decoded off the main thread,
 * so on a slow connection the cover arrives first. A missing or broken file shows
 * the shared missing-media surface.
 */
function LazyPhoto({ src, className }: Readonly<{ src: string; className?: string }>) {
  const url = publicMediaUrl(src);
  const [failed, setFailed] = useState(false);
  return (
    <div className={cn("relative overflow-hidden bg-[color-mix(in_srgb,var(--brand)_5%,#f6f7f9)]", className)}>
      {url && !failed ? (
        <WatchedImg
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="media-hover-img h-full w-full object-cover"
          onBroken={() => setFailed(true)}
        />
      ) : (
        <MediaSurfaceFallback />
      )}
    </div>
  );
}

/**
 * The photo in the full-screen viewer. When the file is missing or fails to
 * load it says so, instead of leaving an empty black screen. Key it by photo
 * so a failure does not carry over to the next one.
 */
function ViewerPhoto({ src, alt }: Readonly<{ src: string | null | undefined; alt: string }>) {
  const [failed, setFailed] = useState(false);
  const url = publicMediaUrl(src);
  if (!url || failed) {
    return (
      <div
        role="img"
        aria-label={`${alt} (could not be loaded)`}
        className="flex aspect-[4/3] w-full max-w-md flex-col items-center justify-center gap-2 rounded-md border border-white/15 bg-white/5 px-4 text-center"
      >
        <ImageOff className="size-6 text-white/60" aria-hidden />
        <p className="text-sm text-white/85" aria-hidden>
          This photo could not be loaded.
        </p>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="max-h-[calc(100dvh-13rem)] w-auto max-w-full select-none rounded-md object-contain motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-300"
    />
  );
}

/** The gallery without the viewer, used while the lightbox is switched off. */
function StaticGallery({ items, projectName }: Readonly<{ items: GalleryItem[]; projectName: string }>) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3" aria-label={`${projectName} photos`}>
      {items.map((item, position) => (
        <li key={item.id} className="min-w-0">
          <figure className="flex h-full flex-col overflow-hidden rounded-lg border border-border bg-white">
            <div className="relative aspect-[4/3]">
              <PhotoFrame
                src={item.src}
                alt={altFor(item, projectName, position, items.length)}
                className="absolute inset-0 h-full w-full"
              />
              <KindBadge kind={item.kind} />
            </div>
            {item.caption ? (
              <figcaption className="line-clamp-2 px-2.5 py-2 text-xs text-muted-foreground sm:text-sm">{item.caption}</figcaption>
            ) : null}
          </figure>
        </li>
      ))}
    </ul>
  );
}

/**
 * The full-screen viewer: previous/next, arrow keys, Home/End, swipe and a
 * thumbnail rail. Controlled by its caller, which owns the photo tiles.
 */
function PhotoViewer({
  items,
  projectName,
  open,
  onOpenChange,
  index,
  onIndexChange,
}: Readonly<{
  items: GalleryItem[];
  projectName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  index: number;
  onIndexChange: (index: number) => void;
}>) {
  const swipeStart = useRef<number | null>(null);
  const total = items.length;
  const position = wrapIndex(index, total);
  const current = items[position];
  if (total === 0 || !current) return null;

  const go = (next: number) => onIndexChange(wrapIndex(next, total));

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      go(position + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(position - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      go(0);
    } else if (event.key === "End") {
      event.preventDefault();
      go(total - 1);
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse") return;
    swipeStart.current = event.clientX;
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (swipeStart.current === null) return;
    const delta = event.clientX - swipeStart.current;
    swipeStart.current = null;
    if (Math.abs(delta) < 48) return;
    go(delta < 0 ? position + 1 : position - 1);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/90 motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          onKeyDown={onKeyDown}
          className="fixed inset-0 z-50 flex flex-col text-white outline-none motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in-0"
        >
          <div className="flex items-center justify-between gap-3 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5">
            <div className="min-w-0">
              <DialogPrimitive.Title className="truncate text-sm font-semibold">{projectName}</DialogPrimitive.Title>
              <p className="text-xs tabular-nums text-white/70" aria-live="polite">
                Photo {position + 1} of {total}
                {current.kind !== "photo" ? ` · ${KIND_LABEL[current.kind]}` : ""}
              </p>
            </div>
            <DialogPrimitive.Close className={ROUND_BUTTON}>
              <X className="size-5" aria-hidden />
              <span className="sr-only">Close photos</span>
            </DialogPrimitive.Close>
          </div>

          <div
            className="relative flex min-h-0 flex-1 touch-pan-y items-center justify-center gap-2 px-2 py-3 sm:px-4"
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
              swipeStart.current = null;
            }}
          >
            {total > 1 ? (
              <button type="button" className={cn(ROUND_BUTTON, "hidden sm:grid")} onClick={() => go(position - 1)}>
                <ChevronLeft className="size-5" aria-hidden />
                <span className="sr-only">Previous photo</span>
              </button>
            ) : null}
            <figure className="flex h-full min-w-0 flex-1 flex-col items-center justify-center">
              <ViewerPhoto key={current.id} src={current.src} alt={altFor(current, projectName, position, total)} />
              {current.caption ? (
                <DialogPrimitive.Description asChild>
                  <figcaption className="mt-3 max-w-2xl px-2 text-center text-sm leading-6 text-white/85">{current.caption}</figcaption>
                </DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">
                  Use the arrow keys or swipe to move between photos.
                </DialogPrimitive.Description>
              )}
            </figure>
            {total > 1 ? (
              <button type="button" className={cn(ROUND_BUTTON, "hidden sm:grid")} onClick={() => go(position + 1)}>
                <ChevronRight className="size-5" aria-hidden />
                <span className="sr-only">Next photo</span>
              </button>
            ) : null}
          </div>

          {total > 1 ? (
            <div className="flex items-center gap-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
              <button type="button" className={cn(ROUND_BUTTON, "sm:hidden")} onClick={() => go(position - 1)}>
                <ChevronLeft className="size-5" aria-hidden />
                <span className="sr-only">Previous photo</span>
              </button>
              <ul className="flex min-w-0 flex-1 gap-2 overflow-x-auto py-1 sm:justify-center" aria-label="All photos">
                {items.map((item, itemPosition) => {
                  const active = itemPosition === position;
                  return (
                    <li key={item.id} className="shrink-0">
                      <button
                        type="button"
                        onClick={() => go(itemPosition)}
                        aria-current={active ? "true" : undefined}
                        aria-label={`Show photo ${itemPosition + 1}`}
                        className={cn(
                          "relative block size-11 overflow-hidden rounded-md ring-offset-2 ring-offset-black transition-opacity duration-[var(--duration-fast)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:size-12",
                          active ? "opacity-100 ring-2 ring-white" : "opacity-55 hover:opacity-90",
                        )}
                      >
                        <PhotoFrame src={item.src} alt="" className="absolute inset-0 h-full w-full" />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <button type="button" className={cn(ROUND_BUTTON, "sm:hidden")} onClick={() => go(position + 1)}>
                <ChevronRight className="size-5" aria-hidden />
                <span className="sr-only">Next photo</span>
              </button>
            </div>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/**
 * Feature: projects-media-lightbox.
 * Project photos as a grid; any photo opens a full-screen viewer with
 * previous/next, arrow keys, Home/End, swipe and a thumbnail rail.
 */
export function ProjectMediaLightbox({ items, projectName }: Readonly<{ items: GalleryItem[]; projectName: string }>) {
  const enabled = useFeature(PROJECT_FLAGS.mediaLightbox);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const total = items.length;
  if (total === 0) return null;
  if (!enabled) return <StaticGallery items={items} projectName={projectName} />;

  return (
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3" aria-label={`${projectName} photos`}>
        {items.map((item, position) => (
          <li key={item.id} className="min-w-0">
            <figure className="flex h-full flex-col overflow-hidden rounded-lg border border-border bg-white">
              <button
                type="button"
                onClick={() => {
                  setIndex(position);
                  setOpen(true);
                }}
                className={cn(TILE_BUTTON, "aspect-[4/3] w-full")}
                aria-label={openLabel(item, position, total)}
              >
                <PhotoFrame src={item.src} alt="" className="absolute inset-0 h-full w-full" />
                <KindBadge kind={item.kind} />
                <span
                  className="absolute bottom-2 right-2 grid size-8 place-items-center rounded-full bg-black/55 text-white opacity-100 transition-opacity duration-[var(--duration-fast)] sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100"
                  aria-hidden
                >
                  <Expand className="size-3.5" />
                </span>
              </button>
              {item.caption ? (
                <figcaption className="line-clamp-2 px-2.5 py-2 text-xs text-muted-foreground sm:text-sm">{item.caption}</figcaption>
              ) : null}
            </figure>
          </li>
        ))}
      </ul>
      <PhotoViewer
        items={items}
        projectName={projectName}
        open={open}
        onOpenChange={setOpen}
        index={index}
        onIndexChange={setIndex}
      />
    </>
  );
}

/**
 * Feature: projects-single-scroll (gated by the caller), with projects-media-lightbox.
 * The top of the project page: the cover, with the next photos beside it from
 * `sm` (two tiles, four on large screens from five photos) and as thumbnails
 * under it on phones. Any photo, and "See all N photos", opens the full-screen
 * viewer. With the lightbox switched off it is the cover alone, and the page
 * lists the photos in a static grid further down.
 */
export function ProjectMediaHero({ items, projectName }: Readonly<{ items: GalleryItem[]; projectName: string }>) {
  const enabled = useFeature(PROJECT_FLAGS.mediaLightbox);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const total = items.length;
  const cover = items[0];
  if (!cover) return null;

  if (!enabled) {
    return (
      <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-border bg-surface-muted sm:aspect-[16/9] lg:aspect-[21/9]">
        <PhotoFrame src={cover.src} alt={projectName} className="absolute inset-0 h-full w-full" />
      </div>
    );
  }

  const plan = galleryMosaic(total);
  const show = (position: number) => {
    setIndex(position);
    setOpen(true);
  };
  const mosaic = plan.side > 0;

  return (
    <>
      <div
        className={cn(
          "relative border-b border-border bg-surface-muted",
          mosaic &&
            "sm:grid sm:h-[20rem] sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] sm:grid-rows-2 sm:gap-0.5 sm:bg-border lg:h-[26rem]",
          plan.sideLarge === 4 && "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]",
        )}
      >
        <div
          className={cn(
            "relative aspect-[16/10] w-full overflow-hidden bg-surface-muted",
            mosaic ? "sm:row-span-2 sm:aspect-auto sm:h-full" : "sm:aspect-[16/9] lg:aspect-[21/9]",
          )}
        >
          <button type="button" onClick={() => show(0)} className={cn(TILE_BUTTON, "absolute inset-0")} aria-label={openLabel(cover, 0, total)}>
            <PhotoFrame src={cover.src} alt="" fallbackLabel={projectName} className="absolute inset-0 h-full w-full" />
            <KindBadge kind={cover.kind} />
          </button>
          {total > 1 ? (
            <button
              type="button"
              onClick={() => show(0)}
              // 36px to the eye, 44px to the thumb: the ::after widens the touch target on every side.
              className="absolute bottom-2.5 right-2.5 z-10 inline-flex h-9 items-center gap-1.5 rounded-full bg-white/95 px-3 text-[13px] font-medium text-foreground shadow-[var(--shadow-md)] ring-1 ring-black/5 transition-colors duration-[var(--duration-fast)] after:absolute after:-inset-1 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:bottom-3 sm:right-3"
            >
              <Images className="size-4" aria-hidden />
              See all {total} photos
            </button>
          ) : null}
        </div>
        {items.slice(1, 1 + plan.sideLarge).map((item, offset) => {
          const position = offset + 1;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => show(position)}
              aria-label={openLabel(item, position, total)}
              className={cn(
                TILE_BUTTON,
                "hidden min-h-0 bg-surface-muted",
                offset < plan.side ? "sm:block" : "lg:block",
                plan.side === 1 && "sm:row-span-2",
              )}
            >
              <LazyPhoto src={item.src} className="absolute inset-0 h-full w-full" />
              <KindBadge kind={item.kind} />
            </button>
          );
        })}
      </div>
      {plan.phone > 0 ? (
        <ul className="flex gap-1.5 px-4 pt-3 sm:hidden" aria-label={`More photos of ${projectName}`}>
          {items.slice(1, 1 + plan.phone).map((item, offset) => {
            const position = offset + 1;
            const more = offset === plan.phone - 1 ? plan.phoneMore : 0;
            return (
              <li key={item.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => show(position)}
                  aria-label={openLabel(item, position, total, more)}
                  className={cn(TILE_BUTTON, "h-[4.5rem] w-24 rounded-md border border-border bg-surface-muted")}
                >
                  <LazyPhoto src={item.src} className="absolute inset-0 h-full w-full" />
                  {more > 0 ? (
                    <span
                      aria-hidden
                      className="absolute inset-0 grid place-items-center bg-black/50 text-[15px] font-semibold tabular-nums text-white"
                    >
                      +{more}
                    </span>
                  ) : (
                    <KindBadge kind={item.kind} />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <PhotoViewer
        items={items}
        projectName={projectName}
        open={open}
        onOpenChange={setOpen}
        index={index}
        onIndexChange={setIndex}
      />
    </>
  );
}
