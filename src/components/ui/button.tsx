import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "@radix-ui/react-slot";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Button: pill CTAs with restrained depth.
 * Solid fills carry a 1px inner top highlight, a crisp 1px edge and a tight drop shadow
 * (no glow halos). Bordered variants are hairlines that firm up on hover. Sizes are
 * frozen: many layouts depend on h-10 / sm:h-9 and the icon squares.
 */
const buttonVariants = cva(
  [
    "pressable inline-flex select-none items-center justify-center gap-2 whitespace-nowrap text-sm font-medium tracking-[-0.006em] outline-none",
    "transition-[transform,background-color,box-shadow,opacity,border-color,color] duration-[var(--duration-fast)] ease-[var(--ease-out)] motion-reduce:transition-none",
    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none aria-disabled:pointer-events-none aria-disabled:opacity-50",
    "[&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  ].join(" "),
  {
    variants: {
      variant: {
        default: [
          "rounded-full bg-brand text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_0_0_1px_color-mix(in_srgb,var(--brand)_82%,black),0_1px_2px_rgb(15_23_42/0.16),0_6px_16px_-8px_color-mix(in_srgb,var(--brand)_55%,transparent)] hover:bg-brand-hover hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_0_0_1px_color-mix(in_srgb,var(--brand)_72%,black),0_2px_4px_rgb(15_23_42/0.16),0_10px_22px_-10px_color-mix(in_srgb,var(--brand)_60%,transparent)]",
          // Disabled primary: a solid, quiet grey with readable text. Brand at half opacity read as a broken lavender button.
          "disabled:bg-[color-mix(in_srgb,var(--foreground)_9%,white)] disabled:text-[color-mix(in_srgb,var(--foreground)_56%,white)] disabled:opacity-100 disabled:shadow-[inset_0_0_0_1px_rgb(15_23_42/0.06)]",
          "aria-disabled:bg-[color-mix(in_srgb,var(--foreground)_9%,white)] aria-disabled:text-[color-mix(in_srgb,var(--foreground)_56%,white)] aria-disabled:opacity-100 aria-disabled:shadow-[inset_0_0_0_1px_rgb(15_23_42/0.06)]",
        ].join(" "),
        secondary:
          "rounded-full border border-border bg-white text-foreground shadow-[0_1px_2px_rgb(15_23_42/0.06)] hover:border-border-strong hover:bg-[color-mix(in_srgb,var(--foreground)_2.5%,white)]",
        outline:
          "rounded-full border border-border bg-white/80 text-foreground shadow-[0_1px_1px_rgb(15_23_42/0.03)] hover:border-border-strong hover:bg-white",
        ghost:
          "rounded-xl text-text-secondary hover:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] hover:text-foreground active:bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)]",
        success:
          "rounded-full bg-success text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_0_0_1px_color-mix(in_srgb,var(--success)_82%,black),0_1px_2px_rgb(15_23_42/0.14)] hover:bg-[color-mix(in_srgb,var(--success)_86%,black)]",
        destructive:
          "rounded-full bg-destructive text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_0_0_1px_color-mix(in_srgb,var(--destructive)_82%,black),0_1px_2px_rgb(15_23_42/0.14)] hover:bg-[color-mix(in_srgb,var(--destructive)_86%,black)]",
        link: "rounded-md text-brand decoration-brand/40 underline-offset-4 hover:underline hover:decoration-brand focus-visible:ring-offset-0",
        /** Tinted brand action for secondary emphasis inside cards and toolbars. */
        soft: "rounded-full bg-secondary text-brand ring-1 ring-brand/15 ring-inset hover:bg-[color-mix(in_srgb,var(--brand)_12%,white)] hover:ring-brand/25",
      },
      size: {
        default: "h-10 px-4 sm:h-9 sm:px-3.5",
        /** 44px phone touch target, the compact 36px row height from sm up. */
        touch: "h-11 px-4 sm:h-9 sm:px-3.5",
        sm: "h-8 px-3 text-xs [&_svg]:size-3.5",
        lg: "h-12 px-6 text-[15px] sm:h-11",
        icon: "size-10 rounded-full sm:size-9",
        "icon-sm": "size-8 rounded-full",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export { buttonVariants };
