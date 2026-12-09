import { getImageProps, type ImageLoaderProps } from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { preload } from "react-dom";
import { ArrowLeft } from "lucide-react";

/**
 * The seed site photograph IDENTITI already uses for delivered work (see the
 * remaps in src/lib/media/public-url.ts): a site team on a finished slab.
 */
const SITE_PHOTO = "https://images.unsplash.com/photo-1541888946425-d81bb19240f5";

/**
 * Unsplash resizes at its CDN, so the srcset skips a cold hop through /_next/image.
 * The photo sits under an ink scrim: cap at 2048px and q55 (~0.5 MB AVIF, not 2.4 MB at 3840).
 */
function unsplashLoader({ src, width, quality }: ImageLoaderProps) {
  return `${src}?auto=format&fit=crop&w=${Math.min(width, 2048)}&q=${quality ?? 55}`;
}

const { props: photo } = getImageProps({
  src: SITE_PHOTO,
  alt: "Site team standing on a finished concrete slab",
  fill: true,
  sizes: "100vw",
  loader: unsplashLoader,
});

/**
 * Sign-in as one composition: a full-bleed site photograph under an ink scrim,
 * the brand at hero scale, and the form as the only call to action. Server
 * rendered so the photograph and wordmark arrive with the first byte while the
 * client form hydrates.
 */
export function SignInStage({ backLabel, children }: Readonly<{ backLabel: string; children: ReactNode }>) {
  preload(photo.src, { as: "image", imageSrcSet: photo.srcSet, imageSizes: photo.sizes, fetchPriority: "high" });
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-ink text-white outline-none"
    >
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[52svh] min-h-80 lg:inset-y-0 lg:h-auto">
        {/* eslint-disable-next-line @next/next/no-img-element -- getImageProps output; a loader cannot cross into next/image's client component */}
        <img
          {...photo}
          alt="Site team standing on a finished concrete slab"
          fetchPriority="high"
          loading="eager"
          className="object-cover object-[60%_45%] motion-safe:animate-in motion-safe:zoom-in-105 motion-safe:duration-[1800ms] motion-safe:ease-out"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-ink/25 via-ink/65 to-ink lg:bg-gradient-to-r lg:from-ink lg:from-15% lg:via-ink/80 lg:via-40% lg:to-ink/0 lg:to-80%" />
        <div className="absolute inset-x-0 bottom-0 hidden h-40 bg-gradient-to-t from-ink/70 to-transparent lg:block" />
      </div>

      <div className="page-wrap flex w-full flex-1 flex-col px-4 sm:px-6">
        <div className="py-2 sm:py-3">
          <Link
            href="/"
            className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-medium text-white/80 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {backLabel}
          </Link>
        </div>

        <div className="flex flex-1 flex-col justify-end pt-6 pb-7 sm:pb-10 lg:max-w-[27rem] lg:justify-center lg:pt-0 lg:pb-16">
          <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-3 motion-safe:duration-700 motion-safe:ease-out">
            <p className="leading-none">
              <span className="font-display block text-[13px] font-semibold tracking-[0.18em] text-white/75">
                Tatva
              </span>
              <span className="type-display mt-2 block text-[3rem] tracking-[0.02em] text-white sm:text-[3.65rem] lg:text-[4rem]">
                IDENTITI
              </span>
              <span
                className="mt-3.5 block h-1 w-14 rounded-full bg-brand"
                aria-hidden
              />
            </p>
          </div>
          <div className="mt-6 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:delay-150 motion-safe:duration-700 motion-safe:fill-mode-both sm:mt-8">
            {children}
          </div>
        </div>
      </div>
    </main>
  );
}
