import Link from "next/link";
import { cn } from "@/lib/utils";

const MARK_BOX: Record<"sm" | "md" | "lg", string> = {
  sm: "size-7",
  md: "size-8",
  lg: "size-10",
};

type MarkTone = "brand" | "inverse" | "plain";

/**
 * Identiti mark — passport credential + verification seal.
 * Geometric planes (not letterforms). Crisp at 24–40px.
 * Navy plate + warm peach verify chip (Drawn2 energy, Identiti navy).
 */
export function BrandMark({
  size = "md",
  tone = "brand",
  className,
}: Readonly<{ size?: "sm" | "md" | "lg"; tone?: MarkTone; className?: string }>) {
  const id = `identiti-mark-${size}-${tone}`;
  return (
    <span
      className={cn(
        "relative inline-grid shrink-0 place-items-center overflow-hidden",
        MARK_BOX[size],
        tone === "brand" &&
          "rounded-[22%] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.2),0_8px_22px_-8px_color-mix(in_srgb,var(--brand)_55%,transparent)]",
        tone === "inverse" &&
          "rounded-[22%] bg-white/12 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.22)] backdrop-blur-sm",
        tone === "plain" && "rounded-[22%]",
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 40 40" className="size-full" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id={`${id}-plate`} x1="6" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
            <stop stopColor="#3b52f0" />
            <stop offset="0.55" stopColor="#1f35d8" />
            <stop offset="1" stopColor="#1526b0" />
          </linearGradient>
          <linearGradient id={`${id}-warm`} x1="24" y1="22" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop stopColor="#ff9a6b" />
            <stop offset="1" stopColor="#c24400" />
          </linearGradient>
        </defs>

        {tone === "brand" || tone === "plain" ? (
          <rect width="40" height="40" rx="9" fill={`url(#${id}-plate)`} />
        ) : (
          <rect width="40" height="40" rx="9" fill="rgba(255,255,255,0.1)" />
        )}

        {/* Passport card frame */}
        <rect
          x="9.25"
          y="8"
          width="16.5"
          height="22.5"
          rx="2.75"
          stroke={tone === "inverse" ? "rgba(255,255,255,0.92)" : "white"}
          strokeWidth="1.65"
        />
        {/* Photo well */}
        <rect
          x="11.75"
          y="10.75"
          width="6.5"
          height="7.25"
          rx="1.4"
          fill={tone === "inverse" ? "rgba(255,255,255,0.92)" : "white"}
          opacity={tone === "inverse" ? 0.95 : 0.96}
        />
        {/* Identity text rules */}
        <path
          d="M20.25 12.1h3.9M20.25 14.85h3.2M11.75 21.1h11.5M11.75 24.1h9.2M11.75 27.1h7"
          stroke={tone === "inverse" ? "rgba(255,255,255,0.88)" : "white"}
          strokeWidth="1.35"
          strokeLinecap="round"
          opacity={tone === "inverse" ? 0.75 : 0.88}
        />
        {/* Verification seal — Drawn2 terracotta energy */}
        <circle cx="29.25" cy="28.5" r="7.1" fill={`url(#${id}-warm)`} />
        <circle
          cx="29.25"
          cy="28.5"
          r="7.1"
          stroke="rgba(255,255,255,0.35)"
          strokeWidth="0.75"
        />
        <path
          d="M26.15 28.55l1.85 1.85 4.35-4.45"
          stroke="white"
          strokeWidth="1.85"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

/**
 * The line under the lockup in every site footer (home, shell and classic shell). Kept here, not
 * in a "use client" footer, so server components such as the home page can import the string.
 */
export const IDENTITI_TAGLINE = "Professional identity and labelled proof for the built world.";

type LockupTone = "default" | "inverse" | "brand";
type LockupSize = "nav" | "panel" | "hero" | "footer";

const TONE: Record<LockupTone, { tatva: string; identiti: string; rule: string; mark: MarkTone }> = {
  default: { tatva: "text-brand", identiti: "text-foreground", rule: "bg-brand", mark: "brand" },
  inverse: { tatva: "text-white/70", identiti: "text-white", rule: "bg-[linear-gradient(90deg,#ff9a6b,#c24400)]", mark: "inverse" },
  brand: { tatva: "text-brand", identiti: "text-foreground", rule: "bg-brand", mark: "brand" },
};

const SIZE: Record<
  LockupSize,
  { tatva: string; identiti: string; gap: string; rule: string; mark: "sm" | "md" | "lg"; align: string }
> = {
  nav: {
    tatva: "text-[9px] font-semibold uppercase tracking-[0.28em]",
    identiti: "mt-[2px] font-display text-[15px] font-medium leading-none tracking-[0.06em]",
    gap: "gap-3",
    rule: "hidden",
    mark: "sm",
    align: "items-center",
  },
  panel: {
    tatva: "text-[10px] font-semibold uppercase tracking-[0.28em]",
    identiti: "mt-1.5 font-display text-[1.9rem] font-medium tracking-[-0.03em] sm:text-[2.15rem]",
    gap: "gap-3.5",
    rule: "mt-3 h-0.5 w-10",
    mark: "lg",
    align: "items-start",
  },
  hero: {
    tatva: "text-[11px] font-semibold uppercase tracking-[0.3em]",
    identiti: "mt-1.5 font-display text-[2.2rem] font-medium tracking-[-0.035em] sm:text-[2.55rem] lg:text-[2.75rem]",
    gap: "gap-3.5",
    rule: "mt-3 h-0.5 w-11",
    mark: "lg",
    align: "items-start",
  },
  footer: {
    tatva: "text-[9px] font-semibold uppercase tracking-[0.26em]",
    identiti: "mt-1 font-display text-xl font-medium tracking-[-0.025em] sm:text-[1.35rem]",
    gap: "gap-3",
    rule: "hidden",
    mark: "sm",
    align: "items-center",
  },
};

export function IdentitiLockup({
  size = "nav",
  tone = "default",
  showMark = true,
  showRule = size === "panel" || size === "hero",
  className,
}: Readonly<{
  size?: LockupSize;
  tone?: LockupTone;
  showMark?: boolean;
  showRule?: boolean;
  className?: string;
}>) {
  const tones = TONE[tone];
  const scale = SIZE[size];
  return (
    <div className={cn("flex min-w-0", scale.align, scale.gap, className)}>
      {showMark ? (
        <BrandMark
          size={scale.mark}
          tone={tones.mark}
          className={size === "nav" || size === "footer" ? "shrink-0" : "mt-0.5 shrink-0"}
        />
      ) : null}
      <p className="min-w-0 shrink leading-none">
        <span className={cn("block", scale.tatva, tones.tatva)}>Tatva</span>
        <span className={cn("block", scale.identiti, tones.identiti)}>IDENTITI</span>
        {showRule ? <span className={cn("block rounded-full", scale.rule, tones.rule)} aria-hidden /> : null}
      </p>
    </div>
  );
}

/** Linked lockup for site chrome. Visible words form the accessible name (WCAG 2.5.3). */
export function Wordmark({
  compact = false,
  className,
}: Readonly<{ compact?: boolean; className?: string }>) {
  return (
    <Link
      href="/"
      className={cn(
        "inline-flex min-h-11 max-w-full shrink-0 items-center overflow-visible rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        className,
      )}
    >
      {compact ? (
        <>
          <BrandMark size="sm" />
          <span className="sr-only">Tatva IDENTITI home</span>
        </>
      ) : (
        <>
          <IdentitiLockup
            size="nav"
            tone="default"
            showMark
            showRule={false}
            className="max-[359px]:[&>p]:sr-only"
          />
          <span className="sr-only"> home</span>
        </>
      )}
    </Link>
  );
}
