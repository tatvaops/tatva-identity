import type { ReactNode } from "react";
import { SafeMediaImg } from "@/components/identity/media-photo";
import { titleInitials } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";
import { publicMediaUrl } from "@/lib/media/public-url";

/** Light fallback tints per tone. Keys are unchanged; none of them is dark any more. */
const tones: Record<string, string> = {
  site: "#64748b",
  studio: "var(--brand)",
  office: "var(--brand)",
  workshop: "#a16207",
  plant: "#52525b",
  tower: "#475569",
  metro: "#52525b",
  campus: "#0f7a56",
  warehouse: "#78716c",
};

/**
 * Cover band. Shows the real cover when one exists; otherwise a quiet, light
 * drafting-paper surface (never a dark gradient, never artwork behind text).
 */
export function CoverBand({
  tone,
  className,
  children,
  src,
}: {
  tone: string;
  className?: string;
  children?: ReactNode;
  src?: string | null;
}) {
  const image = publicMediaUrl(src);
  const tint = tones[tone] ?? tones.office;
  return (
    <div
      className={cn("relative overflow-hidden", className)}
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
    >
      {image ? <SafeMediaImg src={image} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
      {children}
    </div>
  );
}

/** A caller asking for square corners is drawing an organisation, not a person. */
const SQUARE_RADIUS = /(?:^|\s)(?:[a-z-]+:)*rounded-(?:sm|md|lg|xl|\[)/;

/**
 * The one organisation monogram: a brand-tinted square tile with sans semibold
 * initials and a hairline border. The real logo covers it when one is on file.
 * It never varies by name, so an organisation looks the same on every page.
 */
export function OrgMonogram({
  name,
  initials,
  size = 44,
  className,
  src,
  loading,
}: {
  /** Organisation name; initials are derived from it unless `initials` is given. */
  name?: string | null;
  initials?: string;
  size?: number;
  className?: string;
  src?: string | null;
  /** Pass "lazy" in long lists. */
  loading?: "lazy" | "eager";
}) {
  const image = publicMediaUrl(src);
  const mark = initials ?? orgInitials(name);
  return (
    <span
      className={cn("org-monogram rounded-lg", className)}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, Math.round(size * 0.32)),
        // Inline so a caller's legacy `bg-white` cannot turn the tile into a fourth variant.
        backgroundColor: "color-mix(in srgb, var(--brand) 7%, white)",
      }}
      aria-hidden
    >
      <span className="relative z-0">{mark}</span>
      {image ? (
        <SafeMediaImg src={image} alt="" loading={loading} className="absolute inset-0 z-10 h-full w-full bg-white object-cover" />
      ) : null}
    </span>
  );
}

/**
 * Organisation initials: the first two words ("Demonstration contractor 35" is "DC").
 * The one rule for every organisation tile; people use initialsFromName instead.
 */
export function orgInitials(name?: string | null) {
  return titleInitials(name ?? "") || "\u00b7";
}

/**
 * Avatar with initials behind an optional photo. People are round and keep a
 * soft per-person tint. Organisations (`shape="square"`, or any square-corner
 * class such as `rounded-lg`) render as the shared OrgMonogram and ignore `hue`.
 */
export function InitialsAvatar({
  initials,
  hue,
  size = 48,
  className,
  src,
  shape,
  loading,
}: {
  initials: string;
  hue: number;
  size?: number;
  className?: string;
  src?: string | null;
  shape?: "round" | "square";
  /** Pass "lazy" in long lists, so offscreen photos load only near the viewport. */
  loading?: "lazy" | "eager";
}) {
  const square = shape ? shape === "square" : SQUARE_RADIUS.test(className ?? "");
  if (square) return <OrgMonogram initials={initials} size={size} className={className} src={src} loading={loading} />;
  const image = publicMediaUrl(src);
  return (
    <div
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold tracking-[-0.01em] ring-2 ring-white",
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, Math.round(size * 0.34)),
        // Soft tinted chip with same-hue ink: quieter than a saturated disc, AA contrast.
        background: `hsl(${hue} 44% 92%)`,
        color: `hsl(${hue} 46% 27%)`,
      }}
      aria-hidden
    >
      <span className="relative z-0">{initials}</span>
      {image ? <SafeMediaImg src={image} alt="" loading={loading} className="absolute inset-0 z-10 h-full w-full object-cover" /> : null}
    </div>
  );
}
