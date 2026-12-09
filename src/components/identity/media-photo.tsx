"use client";

import { useState } from "react";
import { publicMediaUrl } from "@/lib/media/public-url";
import { cn } from "@/lib/utils";

const INK_TONES: Record<string, string> = {
  site: "from-slate-800 via-slate-700 to-[#1c2bb3]",
  studio: "from-[#2437d4] via-slate-800 to-slate-700",
  office: "from-[#1c2bb3] via-slate-800 to-slate-700",
  workshop: "from-stone-800 via-slate-800 to-[#2437d4]",
  plant: "from-zinc-800 via-slate-700 to-[#1c2bb3]",
};

/** Quiet light drafting grid — default missing-media surface (no hollow dark panel). */
export function MediaSurfaceFallback({
  className,
  label,
}: {
  className?: string;
  label?: string;
}) {
  return (
    <div
      className={cn("absolute inset-0 bg-[#f1f3f7]", className)}
      aria-hidden={!label}
      role={label ? "img" : undefined}
      aria-label={label}
      style={{
        backgroundImage: [
          "radial-gradient(ellipse 75% 120% at 0% 0%, color-mix(in srgb, var(--brand) 14%, transparent), transparent 72%)",
          "radial-gradient(ellipse 50% 80% at 100% 100%, color-mix(in srgb, var(--brand) 6%, transparent), transparent 70%)",
          "linear-gradient(to right, color-mix(in srgb, var(--foreground) 5%, transparent) 1px, transparent 1px)",
          "linear-gradient(to bottom, color-mix(in srgb, var(--foreground) 5%, transparent) 1px, transparent 1px)",
        ].join(", "),
        backgroundSize: "100% 100%, 100% 100%, 28px 28px, 28px 28px",
      }}
    >
      {label ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
          <span className="font-display text-base font-semibold tracking-tight text-brand/55 sm:text-lg">
            {label}
          </span>
        </div>
      ) : null}
    </div>
  );
}

export function MediaInkFallback({
  className,
  label,
  hue = 228,
  tone = "studio",
}: {
  className?: string;
  label?: string;
  hue?: number;
  tone?: keyof typeof INK_TONES | string;
}) {
  const gradient = INK_TONES[tone] ?? INK_TONES.studio;
  return (
    <div
      className={cn("absolute inset-0 bg-gradient-to-br", gradient, className)}
      aria-hidden={!label}
      role={label ? "img" : undefined}
      aria-label={label}
    >
      <div
        className="absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,.07) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />
      {label ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
          <span
            className="font-display text-lg font-semibold tracking-tight text-white/90 sm:text-xl"
            style={{ textShadow: `0 1px 24px hsl(${hue} 40% 18% / 0.85)` }}
          >
            {label}
          </span>
        </div>
      ) : null}
    </div>
  );
}

export function SafeMediaImg({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={className} referrerPolicy="no-referrer" onError={() => setFailed(true)} />
  );
}

export function MediaPhoto({
  src,
  alt,
  className,
}: {
  src?: string | null;
  alt: string;
  className?: string;
}) {
  const url = publicMediaUrl(src);
  if (!url) return null;
  return <SafeMediaImg src={url} alt={alt} className={className} />;
}

export function PhotoFrame({
  src,
  alt,
  className,
  imgClassName,
  fallback = true,
  fallbackLabel,
  fallbackHue,
  fallbackTone,
}: {
  src?: string | null;
  alt: string;
  className?: string;
  imgClassName?: string;
  fallback?: boolean;
  /** Shown on missing or broken media — initials or a short title. */
  fallbackLabel?: string;
  fallbackHue?: number;
  fallbackTone?: keyof typeof INK_TONES | string;
}) {
  const url = publicMediaUrl(src);
  const [failed, setFailed] = useState(false);
  const show = Boolean(url) && !failed;
  if (!show && !fallback) return null;
  const useInk = Boolean(fallbackTone && fallbackTone in INK_TONES);
  return (
    <div className={cn("relative overflow-hidden bg-[#eceef4]", className)}>
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url!}
          alt={alt}
          referrerPolicy="no-referrer"
          className={cn("media-hover-img h-full w-full object-cover", imgClassName)}
          onError={() => setFailed(true)}
        />
      ) : useInk ? (
        <MediaInkFallback label={fallbackLabel} hue={fallbackHue} tone={fallbackTone} />
      ) : (
        <MediaSurfaceFallback label={fallbackLabel} />
      )}
    </div>
  );
}

export function SafePhotoStrip({
  urls,
  className = "h-28",
}: {
  urls: Array<string | null | undefined>;
  className?: string;
}) {
  const resolved = urls.map((url) => publicMediaUrl(url)).filter((url): url is string => Boolean(url));
  const [failed, setFailed] = useState<string[]>([]);
  const visible = resolved.filter((url) => !failed.includes(url));
  if (visible.length === 0) {
    return <PhotoFrame src={null} alt="Site photos" className={className} fallbackLabel="Site photos" />;
  }
  const cols = ["grid-cols-1", "grid-cols-2", "grid-cols-3"][Math.min(visible.length, 3) - 1];
  return (
    <div className={cn("grid gap-px bg-border", cols)}>
      {visible.map((url) => (
        <div key={url} className={cn("overflow-hidden", className)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt="Site photo"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
            onError={() => setFailed((current) => (current.includes(url) ? current : [...current, url]))}
          />
        </div>
      ))}
    </div>
  );
}
