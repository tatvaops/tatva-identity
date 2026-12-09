import { getImageProps, type ImageLoaderProps } from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { preload } from "react-dom";
import { ArrowLeft } from "lucide-react";
import { IdentitiLockup } from "@/components/brand/identiti-mark";

/**
 * The seed site photograph IDENTITI already uses for delivered work (see the
 * remaps in src/lib/media/public-url.ts): a site team on a finished slab.
 */
const SITE_PHOTO = "https://images.unsplash.com/photo-1541888946425-d81bb19240f5";

/**
 * Unsplash resizes at its CDN, so the srcset skips a cold hop through /_next/image.
 * Cap at 2048px and q55 (~0.5 MB AVIF) — the photo is atmosphere behind the ink panel.
 */
function unsplashLoader({ src, width, quality }: ImageLoaderProps) {
  return `${src}?auto=format&fit=crop&w=${Math.min(width, 2048)}&q=${quality ?? 55}`;
}

const { props: photo } = getImageProps({
  src: SITE_PHOTO,
  alt: "Site team standing on a finished concrete slab",
  fill: true,
  sizes: "(min-width: 1024px) 70vw, 100vw",
  loader: unsplashLoader,
});

/**
 * Sign-in composition: opaque ink auth panel (readable brand + form) beside a
 * full-bleed site photograph. Never draw white type directly on the photo.
 */
export function SignInStage({ backLabel, children }: Readonly<{ backLabel: string; children: ReactNode }>) {
  preload(photo.src, { as: "image", imageSrcSet: photo.srcSet, imageSizes: photo.sizes, fetchPriority: "high" });
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-ink text-white outline-none lg:flex-row"
    >
      {/* Solid ink panel — brand + form always sit on opaque ink, never on the photo. */}
      <section className="relative z-10 flex w-full flex-1 flex-col bg-ink px-4 sm:px-6 lg:max-w-[26rem] lg:flex-none lg:shadow-[12px_0_48px_rgba(11,16,40,0.45)] xl:max-w-[28rem]">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_0%_0%,color-mix(in_srgb,var(--brand)_34%,transparent),transparent_55%),radial-gradient(ellipse_50%_40%_at_100%_100%,color-mix(in_srgb,#c24400_18%,transparent),transparent_50%)]"
        />
        <div className="relative py-2 sm:py-2.5">
          <Link
            href="/"
            className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-medium text-white/80 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {backLabel}
          </Link>
        </div>

        <div className="relative flex flex-1 flex-col justify-center pt-4 pb-8 sm:pb-10 lg:pb-12">
          <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-3 motion-safe:duration-700 motion-safe:ease-out">
            <IdentitiLockup size="panel" tone="inverse" showMark showRule />
          </div>
          <div className="mt-5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:delay-150 motion-safe:duration-700 motion-safe:fill-mode-both sm:mt-6">
            {children}
          </div>
        </div>
      </section>

      {/* Site photo — desktop companion only; mobile stays solid ink so OTP stays readable. */}
      <div aria-hidden className="relative hidden min-h-dvh flex-1 lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element -- getImageProps output; a loader cannot cross into next/image's client component */}
        <img
          {...photo}
          alt=""
          fetchPriority="high"
          loading="eager"
          className="absolute inset-0 h-full w-full object-cover object-[60%_45%] motion-safe:animate-in motion-safe:zoom-in-105 motion-safe:duration-[1800ms] motion-safe:ease-out"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-ink/55 via-ink/15 to-transparent" />
      </div>
    </main>
  );
}
