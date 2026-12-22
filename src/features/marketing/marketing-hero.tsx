import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * First screen of the product. Light and editorial: the value proposition on
 * the left, real records from the network on the right. Below 1024px the
 * records sit under the copy, so a narrow pane never shows an empty field
 * beside the type.
 *
 * `variant="stage"` sets the hero on the light drafting-grid stage with
 * tighter phone spacing, so a passport specimen under the copy starts on the
 * first screen of a phone.
 */
export function MarketingHeroSection({
  copy,
  visual,
  variant = "default",
  labelledBy,
}: Readonly<{
  copy: ReactNode;
  visual: ReactNode;
  variant?: "default" | "stage";
  /** Id of the hero's heading, so the section is announced by it. */
  labelledBy?: string;
}>) {
  const stage = variant === "stage";
  return (
    <section aria-labelledby={labelledBy} className={cn("border-b border-border/70", stage && "marketing-hero")}>
      <div
        className={cn(
          "page-wrap grid px-4 sm:px-6 lg:px-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-12 lg:pb-16 lg:pt-14",
          stage ? "gap-7 pb-10 pt-6 sm:gap-9 sm:pb-12 sm:pt-10" : "gap-8 pb-9 pt-8 sm:pb-12 sm:pt-11",
        )}
      >
        <div className="min-w-0">{copy}</div>
        <div className="min-w-0">{visual}</div>
      </div>
    </section>
  );
}
