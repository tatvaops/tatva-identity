import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Badge: the one chip shape (rounded-full). Tinted fill + 1px inset hairline in the
 * same hue keeps chips crisp on both white cards and the warm page stage. Numbers
 * stay tabular.
 *
 * Colour meanings (one per hue, product-wide):
 *   - verified (verify green): a completed check only, never availability or "open";
 *   - brand: identity, availability and active states;
 *   - neutral: plain facts and ended states;
 *   - warning (amber): something needs attention. Never used for demonstration data;
 *   - danger: errors and refusals;
 *   - demo: demonstration records, neutral with a dashed edge.
 *
 * The earlier names still work: `verify` = verified, `primary` = brand, `muted` =
 * neutral, `default` (brand tint, deeper text) and `outline` (white). `success` is a
 * status chip ("Open", "Accepted"): white with a small green dot, so it never reads
 * as a verification.
 */
const badgeVariants = cva(
  "inline-flex max-w-full min-w-0 items-center gap-1 rounded-full font-medium tracking-[0.01em] tabular-nums ring-1 ring-inset [&_svg:not([class*='size-'])]:size-3 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-secondary text-secondary-foreground ring-brand/12",
        neutral: "bg-surface-muted text-text-secondary ring-[color-mix(in_srgb,var(--foreground)_7%,transparent)]",
        brand: "bg-secondary text-brand ring-brand/15",
        verified: "bg-[#ecf8f3] text-verify ring-verify/20",
        warning: "bg-[#fbf3e8] text-warning ring-warning/20",
        danger: "bg-[#fdecef] text-destructive ring-destructive/18",
        /* Dashed edge via an inset outline, so the chip keeps the exact size of its neighbours. */
        demo: "bg-white text-text-secondary ring-0 outline-1 outline-dashed -outline-offset-1 outline-[color-mix(in_srgb,var(--foreground)_30%,white)]",
        // Earlier names, kept for existing callers.
        verify: "bg-[#ecf8f3] text-verify ring-verify/20",
        success:
          "bg-white text-foreground ring-border-strong before:size-1.5 before:shrink-0 before:rounded-full before:bg-success before:content-['']",
        outline: "bg-white/80 text-text-secondary ring-border-strong",
        primary: "bg-secondary text-brand ring-brand/15",
        muted: "bg-surface-muted text-muted-foreground ring-[color-mix(in_srgb,var(--foreground)_7%,transparent)]",
      },
      size: {
        /** 20px: list rows, cards and inline facts (the default). */
        sm: "px-2 py-0.5 text-[11px] leading-4",
        /** 24px: headers and filter rows. */
        md: "px-2.5 py-1 text-xs leading-4",
      },
    },
    defaultVariants: { variant: "default", size: "sm" },
  },
);

export type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>["variant"]>;

export function Badge({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant, size }), className)} {...props} />;
}

export { badgeVariants };
