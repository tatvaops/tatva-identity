import Link from "next/link";
import { cn } from "@/lib/utils";

const MARK_BOX: Record<"sm" | "md" | "lg", string> = {
  sm: "size-7",
  md: "size-8",
  lg: "size-9",
};

/** Passport-slab TI monogram — ink plate, crisp geometry, not a lazy text tile. */
export function BrandMark({
  size = "md",
  className,
}: Readonly<{ size?: "sm" | "md" | "lg"; className?: string }>) {
  return (
    <span
      className={cn(
        "relative inline-grid shrink-0 place-items-center overflow-hidden bg-brand text-white",
        "rounded-[2px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18),0_1px_2px_rgba(11,16,40,0.18)]",
        MARK_BOX[size],
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 32 32" className="size-[72%]" fill="none">
        <path
          d="M7 9.1h10.6v2.05h-4.15V22.6H11.1V11.15H7V9.1Z"
          fill="currentColor"
        />
        <path d="M20.2 9.1h2.35V22.6H20.2V9.1Z" fill="currentColor" />
        <path d="M7 24.35h15.55" stroke="currentColor" strokeWidth="1.35" strokeLinecap="square" opacity="0.7" />
      </svg>
    </span>
  );
}

type LockupTone = "default" | "inverse" | "brand";
type LockupSize = "nav" | "panel" | "hero" | "footer";

const TONE: Record<LockupTone, { tatva: string; identiti: string; rule: string }> = {
  default: { tatva: "text-brand", identiti: "text-foreground", rule: "bg-brand" },
  inverse: { tatva: "text-white/72", identiti: "text-white", rule: "bg-brand" },
  brand: { tatva: "text-brand", identiti: "text-foreground", rule: "bg-brand" },
};

const SIZE: Record<
  LockupSize,
  { tatva: string; identiti: string; gap: string; rule: string; mark: "sm" | "md" | "lg" }
> = {
  nav: {
    tatva: "text-[9px] font-semibold uppercase tracking-[0.24em]",
    identiti: "mt-[3px] font-display text-[15px] font-semibold leading-none tracking-[0.08em]",
    gap: "gap-2.5",
    rule: "hidden",
    mark: "md",
  },
  panel: {
    tatva: "font-display text-[11px] font-semibold tracking-[0.2em]",
    identiti: "mt-1 font-display text-[1.85rem] font-semibold tracking-[-0.02em] sm:text-[2.1rem]",
    gap: "gap-3",
    rule: "mt-2.5 h-0.5 w-9",
    mark: "md",
  },
  hero: {
    tatva: "font-display text-[12px] font-semibold tracking-[0.2em]",
    identiti: "mt-1 font-display text-[2.15rem] font-semibold tracking-[-0.025em] sm:text-[2.4rem] lg:text-[2.55rem]",
    gap: "gap-3",
    rule: "mt-2.5 h-0.5 w-10",
    mark: "lg",
  },
  footer: {
    tatva: "text-[9px] font-semibold uppercase tracking-[0.2em]",
    identiti: "mt-1 font-display text-lg font-semibold tracking-[-0.02em] sm:text-xl",
    gap: "gap-2.5",
    rule: "hidden",
    mark: "md",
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
    <div className={cn("flex min-w-0 items-start", scale.gap, className)}>
      {showMark ? <BrandMark size={scale.mark} className="mt-px" /> : null}
      <p className="min-w-0 leading-none">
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
        "flex min-h-11 shrink-0 items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        className,
      )}
    >
      {compact ? (
        <>
          <BrandMark size="md" />
          <span className="sr-only">Tatva IDENTITI home</span>
        </>
      ) : (
        <>
          <IdentitiLockup size="nav" tone="default" showMark showRule={false} className="max-[359px]:[&>p]:sr-only" />
          <span className="sr-only"> home</span>
        </>
      )}
    </Link>
  );
}
