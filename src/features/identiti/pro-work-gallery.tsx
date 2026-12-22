"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BadgeCheck, Camera, ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PhotoFrame } from "@/components/identity/media-photo";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { ConfirmationChip, ConfirmationLines } from "@/features/confirmations/confirmation-lines";
import type { PublicConfirmation } from "@/lib/domain/work-confirmation";
import { cn } from "@/lib/utils";

export type WorkPhoto = {
  id: string;
  image_url: string;
  caption: string | null;
  work_category: string | null;
  location: string | null;
  product_used: string | null;
  supervisor_verified: boolean;
  brand_verified: boolean;
  project?: { slug: string; name: string } | null;
  /** Work confirmations by link ("Confirmed by <name>"). Never changes the photo's own label. */
  confirmations?: readonly PublicConfirmation[];
};

function photoTitle(item: WorkPhoto) {
  return item.caption ?? item.work_category;
}

function photoAlt(item: WorkPhoto) {
  return [photoTitle(item) ?? "Work photo", item.location].filter(Boolean).join(", ");
}

function verificationLabel(item: WorkPhoto) {
  if (item.supervisor_verified) return "Supervisor verified";
  if (item.brand_verified) return "Brand verified";
  return "Claimed work photo";
}

function VerificationBadge({ item, className }: { item: WorkPhoto; className?: string }) {
  if (item.supervisor_verified || item.brand_verified) {
    return (
      <Badge variant="verify" className={cn("bg-white px-2 py-1 shadow-sm", className)}>
        <BadgeCheck className="size-3.5" aria-hidden />
        {verificationLabel(item)}
      </Badge>
    );
  }
  return (
    <Badge variant="muted" className={cn("bg-white/95 px-2 py-1 shadow-sm", className)}>
      <Camera className="size-3.5" aria-hidden />
      Claimed work photo
    </Badge>
  );
}

const LIGHTBOX_BUTTON =
  "grid size-11 shrink-0 place-items-center rounded-full bg-white/10 text-white outline-none transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white disabled:opacity-30 [&_svg]:size-5";

function Lightbox({
  items,
  index,
  onIndex,
  onClose,
}: {
  items: WorkPhoto[];
  index: number | null;
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const reduce = useReducedMotion();
  const pointerStart = useRef<number | null>(null);
  const item = index != null ? items[index] : undefined;
  const count = items.length;
  const go = (step: number) => {
    if (index == null || count < 2) return;
    onIndex((index + step + count) % count);
  };

  return (
    <DialogPrimitive.Root open={item != null} onOpenChange={(open) => (open ? null : onClose())}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0b0f19]/95 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className="fixed inset-0 z-50 flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-white outline-none"
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") {
              event.preventDefault();
              go(1);
            } else if (event.key === "ArrowLeft") {
              event.preventDefault();
              go(-1);
            }
          }}
          aria-describedby={undefined}
        >
          {item ? (
            <>
              <div className="flex items-center justify-between gap-3 px-3 py-2 sm:px-5 sm:py-3">
                <p className="text-sm tabular-nums text-white/70" aria-live="polite">
                  Photo {(index ?? 0) + 1} of {count}
                </p>
                <DialogPrimitive.Close className={LIGHTBOX_BUTTON}>
                  <X aria-hidden />
                  <span className="sr-only">Close photo</span>
                </DialogPrimitive.Close>
              </div>

              <div
                className="relative flex min-h-0 flex-1 items-center justify-center gap-2 px-2 sm:gap-4 sm:px-5"
                onPointerDown={(event) => {
                  if (event.pointerType === "touch") pointerStart.current = event.clientX;
                }}
                onPointerUp={(event) => {
                  if (pointerStart.current == null) return;
                  const delta = event.clientX - pointerStart.current;
                  pointerStart.current = null;
                  if (Math.abs(delta) > 48) go(delta < 0 ? 1 : -1);
                }}
              >
                {count > 1 ? (
                  <button type="button" onClick={() => go(-1)} className={cn(LIGHTBOX_BUTTON, "hidden sm:grid")}>
                    <ChevronLeft aria-hidden />
                    <span className="sr-only">Previous photo</span>
                  </button>
                ) : null}
                <div className="relative h-full min-h-0 w-full max-w-5xl flex-1">
                  <AnimatePresence initial={false} mode="wait">
                    <motion.div
                      key={item.id}
                      className="absolute inset-0"
                      initial={{ opacity: 0, scale: reduce ? 1 : 0.985 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: reduce ? 0.1 : 0.2, ease: [0.16, 1, 0.3, 1] }}
                    >
                      <PhotoFrame
                        src={item.image_url}
                        alt={photoAlt(item)}
                        className="h-full w-full bg-transparent"
                        imgClassName="object-contain"
                        fallbackLabel={photoTitle(item) ?? "Work photo"}
                      />
                    </motion.div>
                  </AnimatePresence>
                </div>
                {count > 1 ? (
                  <button type="button" onClick={() => go(1)} className={cn(LIGHTBOX_BUTTON, "hidden sm:grid")}>
                    <ChevronRight aria-hidden />
                    <span className="sr-only">Next photo</span>
                  </button>
                ) : null}
              </div>

              <div className="border-t border-white/10 px-4 py-3 sm:px-5 sm:py-4">
                <div className="mx-auto flex max-w-5xl items-start gap-3">
                  {count > 1 ? (
                    <button type="button" onClick={() => go(-1)} className={cn(LIGHTBOX_BUTTON, "sm:hidden")}>
                      <ChevronLeft aria-hidden />
                      <span className="sr-only">Previous photo</span>
                    </button>
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <DialogPrimitive.Title className="text-[15px] font-semibold break-words">
                      {photoTitle(item) ?? "Work photo"}
                    </DialogPrimitive.Title>
                    {item.location || item.product_used ? (
                      <p className="mt-0.5 text-sm text-white/70">{[item.location, item.product_used].filter(Boolean).join(" · ")}</p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <VerificationBadge item={item} className="shadow-none" />
                      {item.project ? (
                        <Link
                          href={`/projects/${item.project.slug}`}
                          className="inline-flex min-h-11 items-center text-sm font-medium text-white underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
                        >
                          On project: {item.project.name}
                        </Link>
                      ) : null}
                    </div>
                    <ConfirmationLines confirmations={item.confirmations} tone="dark" />
                  </div>
                  {count > 1 ? (
                    <button type="button" onClick={() => go(1)} className={cn(LIGHTBOX_BUTTON, "sm:hidden")}>
                      <ChevronRight aria-hidden />
                      <span className="sr-only">Next photo</span>
                    </button>
                  ) : null}
                </div>
              </div>
            </>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/**
 * Work photo grid for gig-worker pages. With posting-pro-work-lightbox on,
 * each photo opens full screen with its caption and verification label,
 * arrow keys and swipe move between photos.
 */
export function ProWorkGallery({ items }: Readonly<{ items: WorkPhoto[] }>) {
  const lightbox = useFeature("posting-pro-work-lightbox");
  const [index, setIndex] = useState<number | null>(null);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item, position) => {
          const title = photoTitle(item);
          const media = (
            <div className="relative aspect-[4/3] overflow-hidden">
              <PhotoFrame src={item.image_url} alt={photoAlt(item)} className="absolute inset-0 h-full w-full" />
              <span className="absolute left-2.5 top-2.5">
                <VerificationBadge item={item} />
              </span>
              {lightbox ? (
                <span
                  aria-hidden
                  className="absolute right-2.5 bottom-2.5 grid size-8 place-items-center rounded-full bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  <Maximize2 className="size-4" />
                </span>
              ) : null}
            </div>
          );
          return (
            <figure key={item.id} className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-white">
              {lightbox ? (
                <button
                  type="button"
                  onClick={() => setIndex(position)}
                  className="group block w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  aria-label={`View larger: ${photoAlt(item)}. ${verificationLabel(item)}`}
                  aria-haspopup="dialog"
                >
                  {media}
                </button>
              ) : (
                media
              )}
              <figcaption className="flex flex-1 flex-col p-3.5 text-sm">
                {title ? <p className="type-card break-words">{title}</p> : null}
                {item.location || item.product_used ? (
                  <p className="mt-0.5 text-muted-foreground">{[item.location, item.product_used].filter(Boolean).join(" · ")}</p>
                ) : null}
                {item.project ? (
                  <Link
                    href={`/projects/${item.project.slug}`}
                    className="mt-2 inline-flex min-h-6 items-center text-xs font-medium text-brand hover:underline"
                  >
                    On project: {item.project.name}
                  </Link>
                ) : null}
                {lightbox ? (
                  <ConfirmationChip confirmations={item.confirmations} className="mt-2 self-start" />
                ) : (
                  <ConfirmationLines confirmations={item.confirmations} />
                )}
              </figcaption>
            </figure>
          );
        })}
      </div>
      {lightbox ? <Lightbox items={items} index={index} onIndex={setIndex} onClose={() => setIndex(null)} /> : null}
    </>
  );
}
