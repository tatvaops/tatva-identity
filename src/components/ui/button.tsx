import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "@radix-ui/react-slot";
import * as React from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "pressable inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium outline-none transition-[transform,background-color,box-shadow,opacity,border-color,color] duration-[var(--duration-fast)] ease-[var(--ease-out)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "rounded-full bg-brand text-primary-foreground shadow-[var(--shadow-cta)] hover:bg-brand-hover hover:shadow-[0_0_0_1px_color-mix(in_srgb,var(--brand)_22%,transparent),0_14px_44px_-10px_color-mix(in_srgb,var(--brand)_48%,transparent)]",
        secondary:
          "rounded-full border border-border bg-white/90 text-foreground shadow-[var(--shadow-xs)] hover:bg-white hover:border-border-strong",
        outline:
          "rounded-full border border-border bg-white/80 text-foreground hover:bg-white hover:border-border-strong",
        ghost: "rounded-xl text-text-secondary hover:bg-white/70 hover:text-foreground",
        success: "rounded-full bg-success text-white hover:bg-[#0c6849]",
        destructive: "rounded-full bg-destructive text-white hover:bg-[#9f1239]",
        link: "rounded-md text-brand underline-offset-4 hover:underline focus-visible:ring-offset-0",
      },
      size: {
        default: "h-10 px-4 sm:h-9 sm:px-3.5",
        sm: "h-8 px-3 text-xs",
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
