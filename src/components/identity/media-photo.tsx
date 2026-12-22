"use client";

import { useState } from "react";
import { WatchedImg } from "@/components/identity/watched-img";
import { titleInitials } from "@/lib/domain/passport-strength";
import { publicMediaUrl } from "@/lib/media/public-url";
import { cn } from "@/lib/utils";

/**
 * Fallback tones. Every tone is a LIGHT, barely tinted surface: the keys are kept
 * for backward compatibility (callers still pass "site", "studio"...), but none of
 * them renders a dark gradient any more.
 */
const INK_TONES: Record<string, string> = {
  site: "#64748b",
  studio: "var(--brand)",
  office: "var(--brand)",
  workshop: "#a16207",
  plant: "#52525b",
};

/** Two-letter monogram from a name or title ("Courtyard Villa" -> "CV", "AB" -> "AB"). */
function monogram(label?: string | null) {
  return titleInitials(label ?? "") || null;
}

/**
 * The one missing-media surface used across the product: a soft tinted sheet with
 * a faint drafting grid and a SMALL monogram chip. The chip sits top-left in
 * card-sized frames and centres itself in thumbnails (container query), so it can
 * never collide with a caption or title placed over or under the frame.
 */
function FallbackSurface({
  className,
  label,
  tint = "var(--brand)",
}: {
  className?: string;
  label?: string;
  tint?: string;
}) {
  const mark = monogram(label);
  return (
    <div
      className={cn("@container absolute inset-0 overflow-hidden", className)}
      style={{
        backgroundColor: `color-mix(in srgb, ${tint} 7%, #f6f7f9)`,
        backgroundImage: [
          "linear-gradient(180deg, transparent 40%, rgb(255 255 255 / 0.55))",
          `linear-gradient(to right, color-mix(in srgb, ${tint} 9%, transparent) 1px, transparent 1px)`,
          `linear-gradient(to bottom, color-mix(in srgb, ${tint} 9%, transparent) 1px, transparent 1px)`,
        ].join(", "),
        backgroundSize: "100% 100%, 24px 24px, 24px 24px",
        backgroundPosition: "0 0, -1px -1px, -1px -1px",
      }}
      aria-hidden={!label}
      role={label ? "img" : undefined}
      aria-label={label}
    >
      {mark ? (
        <span
          aria-hidden
          className="absolute left-1/2 top-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center text-[10px] font-semibold leading-none tracking-[0.02em] @[4.5rem]:size-7 @[4.5rem]:rounded-md @[4.5rem]:border @[4.5rem]:border-border @[4.5rem]:bg-white @[4.5rem]:text-[11px] @[4.5rem]:shadow-[0_1px_2px_rgb(15_23_42/0.06)] @[11rem]:left-3 @[11rem]:top-3 @[11rem]:size-8 @[11rem]:translate-x-0 @[11rem]:translate-y-0 @[11rem]:rounded-lg @[11rem]:text-xs"
          style={{ color: `color-mix(in srgb, ${tint} 72%, #0f172a)` }}
        >
          {mark}
        </span>
      ) : null}
    </div>
  );
}

/** Missing-media surface (brand tint). `label` becomes a small monogram chip. */
export function MediaSurfaceFallback({
  className,
  label,
}: {
  className?: string;
  label?: string;
}) {
  return <FallbackSurface className={className} label={label} />;
}

/**
 * Toned missing-media surface. Kept under its old name for compatibility; it is
 * no longer an ink (dark) panel and never prints the full label as artwork.
 * `hue` is accepted and ignored.
 */
export function MediaInkFallback({
  className,
  label,
  tone = "studio",
}: {
  className?: string;
  label?: string;
  hue?: number;
  tone?: keyof typeof INK_TONES | string;
}) {
  return <FallbackSurface className={className} label={label} tint={INK_TONES[tone] ?? INK_TONES.studio} />;
}

export function SafeMediaImg({
  src,
  alt,
  className,
  loading,
}: {
  src: string;
  alt: string;
  className?: string;
  /** Pass "lazy" for long lists, so offscreen images load only near the viewport. */
  loading?: "lazy" | "eager";
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return (
    <WatchedImg
      src={src}
      alt={alt}
      className={className}
      loading={loading}
      referrerPolicy="no-referrer"
      onBroken={() => setFailed(true)}
    />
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
  // Prefer an explicit label; otherwise derive a short mark from alt so thumbs never look hollow.
  const surfaceLabel = fallbackLabel ?? (alt ? alt.trim().slice(0, 48) : undefined);
  return (
    <div className={cn("relative overflow-hidden bg-[color-mix(in_srgb,var(--brand)_5%,#f6f7f9)]", className)}>
      {show ? (
        <WatchedImg
          src={url!}
          alt={alt}
          referrerPolicy="no-referrer"
          className={cn("media-hover-img h-full w-full object-cover", imgClassName)}
          onBroken={() => setFailed(true)}
        />
      ) : useInk ? (
        <MediaInkFallback label={surfaceLabel} tone={fallbackTone} />
      ) : (
        <MediaSurfaceFallback label={surfaceLabel} />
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
          <WatchedImg
            src={url}
            alt="Site photo"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
            onBroken={() => setFailed((current) => (current.includes(url) ? current : [...current, url]))}
          />
        </div>
      ))}
    </div>
  );
}
